package io.github.csps0.bettermoodle

import io.github.csps0.bettermoodle.core.Assignment
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.RemoteFile
import io.github.csps0.bettermoodle.core.Site
import io.github.csps0.bettermoodle.core.Submission
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.Tasks
import io.github.csps0.bettermoodle.core.Upload
import io.github.csps0.bettermoodle.core.Work
import io.github.csps0.bettermoodle.core.WorkFile
import io.github.csps0.bettermoodle.ui.Cover
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.json.JSONTokener
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.security.MessageDigest
import java.util.Base64

class CoreTest {
    private val moodle = FakeMoodle()

    @After fun stop() = moodle.close()

    private fun failure(block: suspend () -> Unit): MoodleException {
        try {
            runBlocking { block() }
        } catch (e: MoodleException) {
            return e
        }
        fail("expected a MoodleException")
        throw AssertionError()
    }

    @Test fun siteAddresses() {
        assertEquals("https://moodle.iskola.hu", Site.normalise(" moodle.iskola.hu "))
        assertEquals("https://iskola.hu/moodle", Site.normalise("https://ISKOLA.hu/moodle/course/view.php?id=5&x=a b"))
        assertEquals("https://iskola.hu", Site.normalise("https://iskola.hu/login/index.php"))
        assertEquals("https://iskola.hu", Site.normalise("https://iskola.hu/index.php"))
        assertEquals("https://iskola.hu:8443", Site.normalise("https://iskola.hu:8443/my/"))
        for (bad in listOf("", "   ", "http://iskola.hu", "iskola", "https://", "https://a:b@iskola.hu", "ftp://iskola.hu")) assertNull(bad, Site.normalise(bad))
    }

    @Test fun urlsOnTheSite() {
        val site = "https://iskola.hu/moodle"
        assertEquals("/course/view.php", Site.pathOn(site, "https://iskola.hu/moodle/course/view.php?id=5"))
        for (other in listOf("https://iskola.hu/moodle2/x", "https://iskola.hu.evil.com/moodle/x", "http://iskola.hu/moodle/x", "https://evil.com/?https://iskola.hu/moodle/", null)) {
            assertNull(other, Site.pathOn(site, other))
        }
        assertEquals("5", Site.query("https://x.hu/a?b=1&id=5#c", "id"))
    }

    @Test fun parameterEncoding() = assertEquals(
        "courseids%5B0%5D=3&options%5B0%5D%5Bname%5D=x+y&on=1&off=0",
        MoodleApi.encode(mapOf("courseids" to listOf(3), "options" to listOf(mapOf("name" to "x y")), "on" to true, "off" to false, "none" to null)),
    )

    @Test fun signIn() {
        assertEquals("private", runBlocking { MoodleApi.login(moodle.site, "anna", "jo") }.privateToken)
        assertEquals("Hibás felhasználónév vagy jelszó.", failure { MoodleApi.login(moodle.site, "anna", "rossz") }.message)
    }

    @Test fun refusalIsNotASignOutWhileTheTokenWorks() {
        moodle.answers[MoodleApi.SITE_INFO] = { "{}" }
        assertFalse(failure { MoodleApi(moodle.site, "good").call("something") }.auth)
        moodle.answers.remove(MoodleApi.SITE_INFO)
        assertTrue(failure { MoodleApi(moodle.site, "good").call("something") }.auth)
        assertTrue(failure { MoodleApi(moodle.site, "old").call("something") }.auth)
    }

    @Test fun answersThatAreNotJsonAreErrors() {
        moodle.answers["f"] = { "<html>maintenance</html>" }
        assertEquals("invalidresponse", failure { MoodleApi(moodle.site, "good").call("f") }.code)
        moodle.answers["f"] = { "null" }
        assertEquals(JSONObject.NULL, runBlocking { MoodleApi(moodle.site, "good").call("f") })
    }

    @Test fun unreachableSite() = assertTrue(failure { MoodleApi("http://127.0.0.1:1", "t").call("f") }.network)

    @Test fun tokenOnlyGoesToFilesOfTheSite() {
        val api = MoodleApi("https://iskola.hu/moodle", "SECRET")
        assertEquals("https://iskola.hu/moodle/webservice/pluginfile.php/1/a%20b.pdf?forcedownload=1&token=SECRET", api.fileUrl("https://iskola.hu/moodle/pluginfile.php/1/a%20b.pdf?forcedownload=1"))
        for (url in listOf("https://evil.com/webservice/pluginfile.php/1/a", "https://iskola.hu/moodle/course/view.php", "https://iskola.hu/webservice/pluginfile.php/1", "https://iskola.hu/moodle/webservice/pluginfile.php@evil.com/x", "")) {
            assertNull(url, api.fileUrl(url))
        }
    }

    @Test fun files() {
        val url = "${moodle.site}/pluginfile.php/1/a.txt"
        assertEquals("file body", runBlocking { MoodleApi(moodle.site, "good").fetchText(url) })
        assertTrue(failure { MoodleApi(moodle.site, "old").fetchText(url) }.auth)
    }

    /** A handed-in .json file looks like one of Moodle's error answers. */
    @Test fun jsonFile() {
        moodle.file = """{"error":"mine"}""" to "application/json"
        assertEquals(moodle.file.first, runBlocking { MoodleApi(moodle.site, "good").fetchText("${moodle.site}/pluginfile.php/1/a.json") })
    }

    /** The connection can also drop halfway through a file. */
    @Test fun brokenDownload() {
        java.net.ServerSocket(0).use { server ->
            Thread {
                server.accept().use { s ->
                    s.getInputStream().read(ByteArray(4096))
                    s.getOutputStream().write("HTTP/1.1 200 OK\r\nContent-Type: text/plain\r\nTransfer-Encoding: chunked\r\n\r\n64\r\nhalf".toByteArray())
                }
            }.start()
            val site = "http://127.0.0.1:${server.localPort}"
            assertTrue(failure { MoodleApi(site, "good").fetchText("$site/pluginfile.php/1/a.txt") }.network)
        }
    }

    /** Every kind of request goes on after a renewal, and a refused renewal is not repeated. */
    @Test fun renewal() {
        val url = "${moodle.site}/pluginfile.php/1/a.txt"
        val file = File.createTempFile("bmtest", ".txt").apply { deleteOnExit() }
        moodle.answers["f"] = { "1" }
        for (request in listOf<suspend (MoodleApi) -> Any>({ it.fetchText(url) }, { it.fetchTo(url, file) }, { it.call("f") })) {
            var asked = 0
            runBlocking { request(MoodleApi(moodle.site, "old") { asked++; "good" }) }
            assertEquals(1, asked)
            assertTrue(failure { request(MoodleApi(moodle.site, "old") { asked++; "also bad" }) }.auth)
            assertEquals(2, asked)
        }
        assertEquals("file body", file.readText())
    }

    @Test fun playback() {
        fun of(content: String) = Parse.playback(JSONObject("{\"content\":$content}"))
        val drive = of("""{"type":"drive","fileurl":"https://drive.google.com/file/d/1abcDEF_-9/preview"}""")
        assertEquals("drive" to "1abcDEF_-9", drive.type to drive.providerId)
        assertEquals("dQw4w9WgXcQ", of("""{"type":"youtube","providerid":"dQw4w9WgXcQ","fileurl":"https://www.youtube.com/embed/dQw4w9WgXcQ"}""").providerId)
        val upload = of("""{"type":"file","fileurl":"${moodle.site}/webservice/pluginfile.php/5/v.mp4","filename":"","mimetype":"video/mp4","isaudio":false}""")
        assertEquals("video.mp4", upload.file?.name)
        assertTrue(of("""{"type":"link","fileurl":"https://x.hu/a.m3u8","ishls":true}""").hls)
        assertEquals("", of("{}").type)
    }

    @Test fun draftUpload() {
        val file = File.createTempFile("bmtest", ".txt").apply { writeText("tartalom"); deleteOnExit() }
        val api = MoodleApi(moodle.site, "good")
        var last = 0f
        assertEquals(77L, runBlocking { api.uploadDraft(listOf("é \"a\".txt" to file)) { last = it } })
        assertTrue(last > 0.5f)
        assertTrue(moodle.uploadBody.contains("filename=\"é %22a%22.txt\"") && moodle.uploadBody.contains("tartalom") && moodle.uploadBody.trimEnd().endsWith("--"))
        moodle.uploadBodies.clear()
        assertEquals(77L, runBlocking { api.uploadDraft(listOf("a.txt" to file, "b.txt" to file)) { last = it } })
        assertEquals(listOf("0", "77"), moodle.uploadBodies.map { Regex("name=\"itemid\"\r\n\r\n(\\d+)").find(it)!!.groupValues[1] })
        assertEquals(1f, last)
        moodle.upload = """[{"filename":"a.txt","error":"The file is too large","errortype":"fileoversized"}]"""
        assertEquals("a.txt: A fájl nagyobb a megengedettnél.", failure { api.uploadDraft(listOf("a.txt" to file)) }.message)
    }

    @Test fun browserSignInBelongsToThisRequest() {
        fun md5(s: String) = MessageDigest.getInstance("MD5").digest(s.toByteArray()).joinToString("") { "%02x".format(it) }
        fun link(root: String, pass: String) = "bettermoodle://token=" + Base64.getEncoder().encodeToString("${md5(root + pass)}:::tok:::priv".toByteArray())
        val site = "https://iskola.hu"
        val ok = MoodleApi.readBrowserLogin(link(site, "p1"), setOf(site), "p1")
        assertEquals("tok", ok?.token)
        assertEquals("priv", ok?.privateToken)
        assertNull(MoodleApi.readBrowserLogin(link(site, "p2"), setOf(site), "p1"))
        assertNull(MoodleApi.readBrowserLogin(link("https://evil.com", "p1"), setOf(site), "p1"))
        for (bad in listOf(null, "", "bettermoodle://", "bettermoodle://token=%%%", "bettermoodle://token=YWJj")) assertNull(MoodleApi.readBrowserLogin(bad, setOf(site), "p1"))
    }

    @Test fun htmlAsText() {
        assertEquals("Első & második\n\u2022 egy\n\u2022 kettő", Html.toText("<p>Első &amp;  második</p><ul><li>egy</li><li>kettő</li></ul><script>x()</script>"))
        assertEquals("<b> é \u2026", Html.toText("&lt;b&gt; &#233; &hellip;"))
        assertEquals("<p>a &lt;b&gt;<br>c</p><p>d</p>", Html.fromPlain("a <b>\nc\n\nd"))
        assertFalse(Html.hasMedia(Html.framesToLinks("a<iframe src='https://y.com/e'></iframe>")))
        assertTrue(Html.framesToLinks("a<iframe width=1 src=\"https://y.com/e\"></iframe>b").let { "iframe" !in it && "href=\"https://y.com/e\"" in it && it.endsWith("b") })
    }

    @Test fun parsing() {
        moodle.fill()
        fun data(f: String) = JSONTokener(moodle.answers.getValue(f)(emptyMap())).nextValue()
        val sections = Parse.sections(data("core_course_get_contents"))
        assertEquals(listOf(2, 5), sections.map { it.modules.size })
        assertTrue(sections[1].modules.last().locked)
        val a = Parse.assignments(data("mod_assign_get_assignments")).first()
        assertEquals(listOf(".pkt", ".pdf"), a.types)
        assertTrue(a.fileEnabled && !a.textEnabled && !a.draftsEnabled)
        val s = Parse.submission(data("mod_assign_get_submission_status"), false)
        assertEquals("labor_v1.pkt", s.files.single().name)
        assertEquals(6, Parse.events(data("core_calendar_get_action_events_by_timesort")).size)
        assertEquals("Kurzus összesen", Parse.gradeItems(data("gradereport_user_get_grade_items")).last().name)
        assertEquals(4, Parse.courses(data("core_enrol_get_users_courses")).count { !it.isPast(2000) })
        assertNotNull(Parse.notifications(data("message_popup_get_popup_notifications")).first().url)
    }

    @Test fun repliesFollowTheirPost() {
        fun post(id: Int, parent: Int, time: Int, deleted: Boolean = false) = """{"id":$id,"parentid":$parent,"timecreated":$time,"isdeleted":$deleted,"subject":"$id"}"""
        val posts = Parse.posts(JSONObject("""{"posts":[${post(4, 1, 40)},${post(3, 2, 30)},${post(1, 0, 10)},${post(2, 1, 20)},${post(6, 5, 60)},${post(5, 1, 50, true)}]}"""))
        // A reply whose parent was deleted must still be shown.
        assertEquals(listOf(0 to 1L, 1 to 2L, 2 to 3L, 1 to 4L, 0 to 6L), posts.map { it.first to it.second.id })
    }

    @Test fun handInChecks() {
        val a = Assignment(1, 1, "", "", emptyList(), 0, 0, 0, false, false, true, false, 2, 5, listOf(".pdf"))
        val file = File.createTempFile("bmtest", ".pdf").apply { writeText("1234"); deleteOnExit() }
        val old = WorkFile.Existing(RemoteFile("a.pdf", "u", 1, "", 0))
        fun added(name: String) = WorkFile.Added(name, file)
        assertNull(Upload.problem(a, listOf(old, added("B.PDF")), ""))
        assertNotNull(Upload.problem(a, listOf(old, added("a.pdf")), ""))
        assertNull(Upload.problem(a, listOf(old.copy(keep = false), added("a.pdf")), ""))
        assertNotNull(Upload.problem(a, listOf(old.copy(keep = false)), ""))
        assertNotNull(Upload.problem(a, listOf(added("a.docx")), ""))
        assertNotNull(Upload.problem(a, listOf(added("a.pdf"), added("b.pdf"), added("c.pdf")), ""))
        assertNotNull(Upload.problem(a.copy(maxBytes = 3), listOf(added("a.pdf")), ""))
    }

    private fun assignment(due: Long, opens: Long = 0, cutoff: Long = 0, offline: Boolean = false) = Parse.assignments(
        JSONObject("""{"courses":[{"id":7,"fullname":"Fizika &amp; kémia","assignments":[{"id":1,"cmid":9,"name":"x","duedate":$due,"allowsubmissionsfromdate":$opens,"cutoffdate":$cutoff,"nosubmissions":${if (offline) 1 else 0}}]}]}"""),
    ).single()

    private fun submission(status: String, grading: String = "notgraded", extension: Long = 0) =
        Parse.submission(JSONObject("""{"lastattempt":{"submission":{"status":"$status"},"gradingstatus":"$grading","extensionduedate":$extension}}"""), false)

    @Test fun tasksAreSortedIntoParts() {
        val now = 1000L
        fun part(a: Assignment, s: Submission?) = Tasks.part(Task(a, s), now)
        assertEquals("Fizika & kémia" to 7L, assignment(1).let { it.courseName to it.courseId })
        assertEquals(Tasks.Part.Late, part(assignment(900), submission("new")))
        assertEquals(Tasks.Part.Late, part(assignment(900), submission("draft")))
        assertEquals(Tasks.Part.Past, part(assignment(900), submission("submitted")))
        assertEquals(Tasks.Part.Past, part(assignment(2000), submission("submitted")))
        assertEquals(Tasks.Part.Past, part(assignment(900), submission("new", "graded")))
        assertEquals(Tasks.Part.Coming, part(assignment(900), submission("new", extension = 1500)))
        assertEquals("closed for good", Tasks.Part.Past, part(assignment(800, cutoff = 900), submission("new")))
        assertEquals("closed, but extended", Tasks.Part.Coming, part(assignment(800, cutoff = 900), submission("new", extension = 1500)))
        assertEquals(Tasks.Part.Undated, part(assignment(0), submission("new")))
        assertEquals(Tasks.Part.Later, part(assignment(3000, opens = 2000), submission("new")))
        assertEquals("a test on paper", Tasks.Part.Coming, part(assignment(2000, offline = true), submission("new")))
        assertEquals("a test on paper, written", Tasks.Part.Past, part(assignment(900, offline = true), submission("new")))
        assertEquals("not known is not late", Tasks.Part.Past, part(assignment(900), null))
        val teacher = Parse.submission(JSONObject("""{"gradingsummary":{"participantcount":20}}"""), false)
        assertEquals(Work.Unknown, Tasks.work(assignment(900), teacher))
    }

    /** The extension writes the same (dueSide() in tasks.js). */
    @Test fun deadlinesInTwoLines() {
        val today = java.time.LocalDate.of(2026, 3, 11) // a Wednesday
        fun at(day: Long, hour: Int, minute: Int = 0) = today.plusDays(day).atTime(hour, minute).atZone(java.time.ZoneId.systemDefault()).toEpochSecond()
        val now = at(0, 12)
        fun side(due: Long) = Format.dueSide(due, now).let { listOf(it.main, it.small, if (it.late) "late" else if (it.soon) "soon" else "") }
        assertEquals(listOf("2 napja lejárt", "márc. 9.", "late"), side(at(-2, 23, 59)))
        assertEquals(listOf("Tegnap lejárt", "23:59", "late"), side(at(-1, 23, 59)))
        assertEquals(listOf("Ma lejárt", "08:00", "late"), side(at(0, 8)))
        assertEquals(listOf("Ma", "20:00", "soon"), side(at(0, 20)))
        assertEquals(listOf("Holnap", "20:00", ""), side(at(1, 20)))
        assertEquals(listOf("Vasárnap", "10:15", ""), side(at(4, 10, 15)))
        assertEquals(listOf("Márc. 18.", "10:15", ""), side(at(7, 10, 15)))
    }

    /** The extension's scripts/test-covers.mjs checks the same names, so a course looks the same everywhere. */
    @Test fun coversOfCourses() {
        val names = File("../../scripts/covers-names.txt").readLines().filter { '\t' in it }.map { it.split('\t') }
        assertTrue(names.size > 30)
        for ((name, subject) in names) assertEquals(name, subject, Cover.subjectOf(name).ifEmpty { "-" })
        assertEquals(listOf(0, 1, 2, 3), listOf(24L, 48L, 49L, 21L).map(Cover::colourOf))
    }
}
