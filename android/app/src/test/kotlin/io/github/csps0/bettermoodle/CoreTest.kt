package io.github.csps0.bettermoodle

import io.github.csps0.bettermoodle.core.Aside
import io.github.csps0.bettermoodle.core.Assignment
import io.github.csps0.bettermoodle.core.CalendarMonth
import io.github.csps0.bettermoodle.core.CodeException
import io.github.csps0.bettermoodle.core.Course
import io.github.csps0.bettermoodle.core.CourseCovers
import io.github.csps0.bettermoodle.core.Event
import io.github.csps0.bettermoodle.core.Format
import io.github.csps0.bettermoodle.core.Grading
import io.github.csps0.bettermoodle.core.Html
import io.github.csps0.bettermoodle.core.MoodleApi
import io.github.csps0.bettermoodle.core.MoodleException
import io.github.csps0.bettermoodle.core.Names
import io.github.csps0.bettermoodle.core.Parse
import io.github.csps0.bettermoodle.core.Post
import io.github.csps0.bettermoodle.core.RemoteFile
import io.github.csps0.bettermoodle.core.Site
import io.github.csps0.bettermoodle.core.Settings
import io.github.csps0.bettermoodle.core.Shape
import io.github.csps0.bettermoodle.core.ShareCode
import io.github.csps0.bettermoodle.core.Submission
import io.github.csps0.bettermoodle.core.Task
import io.github.csps0.bettermoodle.core.Tasks
import io.github.csps0.bettermoodle.core.PathTravel
import io.github.csps0.bettermoodle.core.ThemeSpec
import io.github.csps0.bettermoodle.core.Themes
import io.github.csps0.bettermoodle.core.Upload
import io.github.csps0.bettermoodle.core.Work
import io.github.csps0.bettermoodle.core.WorkFile
import io.github.csps0.bettermoodle.core.Report
import io.github.csps0.bettermoodle.core.builtInThemes
import io.github.csps0.bettermoodle.core.objects
import io.github.csps0.bettermoodle.core.text
import io.github.csps0.bettermoodle.ui.Cover
import io.github.csps0.bettermoodle.ui.coverStyles
import io.github.csps0.bettermoodle.ui.coverSubjects
import io.github.csps0.bettermoodle.ui.otherCovers
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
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
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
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

    /** While the user has something to do on the website first, Moodle leaves every course out of its lists without a word. */
    @Test fun emptyListsOfCoursesAreNotBelieved() {
        val lists = mapOf("core_enrol_get_users_courses" to "[]", "mod_assign_get_assignments" to """{"courses":[],"warnings":[]}""")
        val api = MoodleApi(moodle.site, "good")
        for ((function, none) in lists) moodle.answers[function] = { none }
        moodle.answers["core_course_get_contents"] = { """{"exception":"x","errorcode":"errorcoursecontextnotvalid","message":"Not in this course"}""" }

        // A user without courses, also where Moodle does not offer its calendar.
        moodle.answers[MoodleApi.SITE_INFO] = { "{}" }
        for ((function, none) in lists) assertEquals(none, runBlocking { api.call(function) }.toString())
        assertEquals("Not in this course", failure { api.call("core_course_get_contents") }.message)

        moodle.answers["core_calendar_get_action_events_by_timesort"] = { """{"exception":"x","errorcode":"usernotfullysetup","message":""}""" }
        for (function in lists.keys + "core_course_get_contents") assertTrue(function, failure { api.call(function) }.onSite)

        // Who has courses is not asked again.
        moodle.calls.clear()
        moodle.answers["core_enrol_get_users_courses"] = { """[{"id":1}]""" }
        runBlocking { api.call("core_enrol_get_users_courses") }
        assertEquals(1, moodle.calls.size)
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

    /** HTML makes one space of several, and none of those in front of a line. In a program they mean something. */
    @Test fun typedTextKeepsItsShape() {
        val s = "&nbsp;"
        assertEquals("<p>Szia!<br>Ez &lt;b&gt;nem&lt;/b&gt; kövér &amp; &quot;jó&quot;.</p><p>Üdv,<br>Anna</p>", Html.fromPlain("\n \nSzia!\nEz <b>nem</b> kövér & \"jó\".\n\n\nÜdv,\r\nAnna  "))
        assertEquals("", Html.fromPlain(" \n "))
        assertEquals(
            "<p>$s$s$s${s}for i in range(3):<br>$s$s$s$s$s$s$s${s}print(i,$s$s &quot;x&quot;)</p><p>$s$s$s$s# vége</p>",
            Html.fromPlain("    for i in range(3):\n        print(i,   \"x\")\n\n    # vége"),
        )
        // A tab is four of them, and those at the end of a line are nothing.
        assertEquals("<p>if a:<br>$s$s$s${s}b</p><p>c</p>", Html.fromPlain("if a:\n\tb  \n \t\nc\n"))
    }

    /** Up to Moodle 3.11 the whole table of a rubric or a marking guide stands before the grade. */
    @Test fun gradeWithoutItsRubric() {
        val rubric = "<div class=\"advancedgrade\"><div class=\"gradingform_rubric\"><table><tr><td>Tartalom</td><td><div class=\"definition\">Hiányos</div>0 pont</td></tr></table></div></div>"
        fun grade(html: String) = Parse.submission(JSONObject().put("feedback", JSONObject().put("gradefordisplay", html)), false).grade
        assertEquals(listOf("4,00 / 5,00", "", "4,00", "-"), listOf("${rubric}4,00&nbsp;/&nbsp;5,00", rubric, "<div>4,00</div>", "-").map(::grade))
    }

    @Test fun parsing() {
        moodle.fill()
        fun data(f: String) = JSONTokener(moodle.answers.getValue(f)(emptyMap())).nextValue()
        val sections = Parse.sections(data("core_course_get_contents"))
        assertEquals(listOf(2, 5), sections.map { it.modules.size })
        assertTrue(sections[1].modules.last().locked)
        // A section inside a section comes at the end of the course and belongs to a row. Of a locked one Moodle sends only the description.
        fun row(id: Int, type: String, instance: Int, open: Boolean = true) = "{\"id\":$id,\"name\":\"$type $instance\",\"modname\":\"$type\",\"instance\":$instance,\"uservisible\":$open,\"visible\":1}"
        fun section(name: String, inside: Int?, vararg rows: String, summary: String = "") = "{\"id\":1,\"name\":\"$name\",\"summary\":\"$summary\",\"component\":${inside?.let { "\"mod_subsection\"" }},\"itemid\":$inside,\"modules\":[${rows.joinToString(",")}]}"
        val nested = Parse.sections(JSONArray("[${section("first", null, row(1, "page", 1), row(2, "subsection", 1), row(3, "subsection", 2, open = false), row(4, "page", 2))},${section("inside 1", 1, row(5, "page", 3))},${section("inside 2", 2, summary = "Next week.")},${section("inside 3", 3, row(6, "page", 4))}]"))
        assertEquals(listOf("first", "inside 3"), nested.map { it.name })
        assertEquals(listOf(1L to false, 2L to false, 5L to true, 3L to false, 4L to false), nested[0].modules.map { it.id to it.inner })
        assertEquals("Next week.", nested[0].modules[3].description)
        // A whole section that is locked says what opens it, even when there is nothing else to say about it.
        val closed = Parse.sections(JSONArray("""[{"id":7,"name":"Later","summary":"","uservisible":false,"availabilityinfo":"Available from <strong>12 January</strong>","modules":[]},
            {"id":8,"name":"Hidden","summary":"","uservisible":false,"modules":[]},{"id":9,"name":"Empty","summary":"","uservisible":true,"modules":[]}]"""))
        assertEquals(listOf(7L to "Available from 12 January", 8L to ""), closed.map { it.id to it.lockedReason })
        assertTrue(closed.all { it.locked } && nested.none { it.locked })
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

    /** Only what can still be done is late. */
    @Test fun whatIsStillToDo() {
        fun event(type: String, time: Long, cmid: Long = 1, works: Int = 1, can: Boolean = true) =
            """{"id":$time,"name":"x","modulename":"assign","eventtype":"$type","timesort":$time,"url":"https://moodle.example/mod/assign/view.php?id=$cmid","action":{"name":"x","itemcount":$works,"actionable":$can}}"""
        fun left(vararg events: String, late: Boolean = true) =
            Event.open(Event.valid(Parse.events(JSONObject("{\"events\":[${events.joinToString(",")}]}"))), 200, late).map { it.time }
        // What has opened or begun is not over.
        assertEquals(listOf(90L, 100L, 300L), left(event("open", 101), event("opensubmission", 102), event("meeting_start", 103), event("meeting_start", 300), event("due", 100), event("", 90)))
        // Moodle takes nothing for it any more. Before its time that can also mean: not yet.
        assertEquals(listOf(110L, 300L), left(event("due", 100, cmid = 1, can = false), event("due", 110, cmid = 2), event("due", 300, cmid = 3, can = false)))
        // All of it is graded.
        assertEquals(listOf(110L, 300L), left(event("gradingdue", 100, works = 0), event("gradingdue", 110, works = 3), event("gradingdue", 300, works = 0)))
        // Whoever got more time has a second day, and the first one is nothing to them.
        assertEquals(listOf(400L), left(event("due", 100), event("extension", 400)))
        assertEquals("the teacher has put it off for everybody since then, and further", listOf(250L), left(event("due", 250), event("extension", 220)))
        assertEquals("that of another one", listOf(100L, 400L), left(event("due", 100, cmid = 1), event("extension", 400, cmid = 2)))
        assertEquals("the user does not want to see it", listOf(300L), left(event("due", 100, cmid = 1), event("due", 300, cmid = 2), late = false))
    }

    /** Moodle sorts the events into days of the time zone in the user's profile. On a phone that lives by another one they are on other days. */
    @Test fun daysOfTheCalendar() {
        val budapest = ZoneId.of("Europe/Budapest")
        fun at(date: LocalDate, hour: Int = 0, minute: Int = 0) = date.atTime(hour, minute).atZone(budapest).toEpochSecond()
        val (december, january) = listOf(YearMonth.of(2026, 12), YearMonth.of(2027, 1))
        fun event(id: Int, start: Long, lasts: Int = 0) = """{"id":$id,"name":"x","timestart":$start,"timeduration":$lasts,"timesort":$start}"""
        val late = event(2, at(december.atDay(2), 23, 59)); val early = event(1, at(december.atDay(2), 8))
        val trip = event(3, at(december.atDay(8), 9), 86400)
        val events = mapOf(december.atDay(2) to "$late,$early", december.atDay(8) to trip, december.atDay(9) to trip, december.atDay(11) to event(4, at(december.atDay(11))), january.atDay(1) to event(5, at(january.atDay(1))))
        fun answer(month: YearMonth, told: Boolean = true) = (1..month.lengthOfMonth()).joinToString(",", "{\"weeks\":[{\"days\":[", "]}]}") { d ->
            """{"mday":$d,${if (told) "\"timestamp\":${at(month.atDay(d))}," else ""}"events":[${events[month.atDay(d)].orEmpty()}]}"""
        }.let(::JSONObject)
        fun days(zone: String, month: YearMonth = december): Map<Int, List<Long>> {
            val parts = listOf(december, january).map { Parse.month(answer(it), ZoneId.of(zone)) }
            return CalendarMonth.days(month, parts, ZoneId.of(zone)).mapValues { (_, list) -> list.map { it.id } }.filterValues { it.isNotEmpty() }
        }
        assertEquals(mapOf(2 to listOf(1L, 2L), 8 to listOf(3L), 9 to listOf(3L), 11 to listOf(4L)), days("Europe/Budapest"))
        assertEquals(mapOf(1 to listOf(5L)), days("Europe/Budapest", january))
        // An hour earlier midnight is still the day before, and New Year's Eve.
        assertEquals(mapOf(2 to listOf(1L, 2L), 8 to listOf(3L), 9 to listOf(3L), 10 to listOf(4L), 31 to listOf(5L)), days("Europe/London"))
        assertEquals(emptyMap<Int, List<Long>>(), days("Europe/London", january))
        assertEquals(mapOf(2 to listOf(1L), 3 to listOf(2L), 8 to listOf(3L), 9 to listOf(3L), 11 to listOf(4L)), days("Asia/Tokyo"))
        // Only then the months beside it are needed too.
        assertEquals(listOf(false, false, true, true), listOf("Europe/Budapest", "Europe/Berlin", "Europe/London", "Asia/Tokyo").map { Parse.month(answer(december), ZoneId.of(it)).shifted })
        assertFalse(Parse.month(answer(december, told = false), ZoneId.of("Asia/Tokyo")).shifted)
    }

    /** A teacher can leave something out of the course's page that still opens from a link. Whoever may change the course sees it there too. */
    @Test fun whatStandsOnTheCoursesPage() {
        fun listed(more: String) = Parse.sections(JSONArray("""[{"id":1,"name":"","summary":"","modules":[{"id":5,"name":"x","modname":"page","visible":1,"uservisible":true$more}]}]""")).single().modules.single().listed
        assertEquals(listOf(true, true, false, true), listOf("", ""","visibleoncoursepage":1""", ""","visibleoncoursepage":0""", ""","visibleoncoursepage":0,"availability":null""").map(::listed))
    }

    /** A day in the calendar is not always the last one for something. */
    @Test fun whatADayIsFor() {
        fun read(type: String, name: String) =
            Parse.events(JSONObject("""{"events":[{"id":1,"name":"$name","activityname":"Témazáró","modulename":"quiz","timesort":5,"eventtype":"$type"}]}""")).single().let { it.name to it.opens }
        assertEquals("Témazáró" to false, read("due", "Témazáró esedékes"))
        assertEquals("Témazáró" to false, read("close", "Témazáró lezárul"))
        // The date alone would not say these.
        assertEquals("Témazáró értékelése esedékes" to false, read("gradingdue", "Témazáró értékelése esedékes"))
        assertEquals("Témazáró megnyílik" to true, read("open", "Témazáró megnyílik"))
        assertEquals("Témazáró megnyílik leadásra" to true, read("opensubmission", "Témazáró megnyílik leadásra"))
        // More time for one student has a day of its own. In the calendar it stands beside the old one, and only its name tells which is which.
        assertEquals("Témazáró esedékes (hosszabbítás)" to false, read("extension", "Témazáró esedékes (hosszabbítás)"))
        // Among the deadlines it takes the place of the old one.
        val new = Parse.newDay(JSONObject("""{"event":{"id":1,"name":"Témazáró esedékes (hosszabbítás)","activityname":"Témazáró","modulename":"assign","timesort":5,"eventtype":"extension","action":{}}}"""))
        assertEquals("Témazáró", new?.name)
    }

    @Test fun repliesFollowTheirPost() {
        fun post(id: Int, parent: Int, time: Int, deleted: Boolean = false) = """{"id":$id,"parentid":$parent,"timecreated":$time,"isdeleted":$deleted,"subject":"$id"}"""
        val posts = Parse.posts(JSONObject("""{"posts":[${post(4, 1, 40)},${post(3, 2, 30)},${post(1, 0, 10)},${post(2, 1, 20)},${post(6, 5, 60)},${post(5, 1, 50, true)}]}"""))
        // A reply whose parent was deleted must still be shown.
        assertEquals(listOf(0 to 1L, 1 to 2L, 2 to 3L, 1 to 4L, 0 to 6L), posts.map { it.first to it.second.id })
    }

    /** Of a post that somebody may not read, such as in a forum of questions and answers, Moodle does not say when it was written. */
    @Test fun postsWithoutTheirTimeStayInOrder() {
        val posts = Parse.posts(JSONObject("""{"posts":[{"id":2,"parentid":1,"timecreated":null,"timemodified":30},{"id":1,"parentid":null,"timecreated":10,"timemodified":10},{"id":3,"parentid":1,"timecreated":20,"timemodified":20}]}"""))
        assertEquals(listOf(1L to 10L, 3L to 20L, 2L to 0L), posts.map { it.second.id to it.second.time })
    }

    /** Moodle does not say whether older topics follow. It leaves out those that the user must not see, and tells how many they were. */
    @Test fun whetherOlderTopicsFollow() {
        fun more(topics: Int, leftOut: Int) = Parse.discussions(JSONObject().put("discussions", JSONArray(List(topics) { JSONObject().put("discussion", it) })).put("warnings", JSONArray(List(leftOut) { JSONObject() }))).more
        assertEquals(listOf(false, false, true, true), listOf(0 to 0, 49 to 0, 50 to 0, 47 to 3).map { (topics, leftOut) -> more(topics, leftOut) })
    }

    /** An answer that got there although the connection was lost is a new one. */
    @Test fun theLastAnswerToAPost() {
        fun post(id: Int, parent: Int = 1, author: String = """{"id":7}""") = """{"id":$id,"parentid":$parent,"author":$author}"""
        fun last(vararg posts: String) = Post.lastAnswer(Parse.posts(JSONObject("""{"posts":[${posts.joinToString(",")}]}""")).map { it.second }, to = 1, user = 7)
        assertEquals(12, last(post(1, parent = 0), post(12), post(3)))
        assertEquals("to another post, somebody else's, nobody knows whose", 0, last(post(1, parent = 0), post(9, parent = 2), post(10, author = """{"id":8}"""), post(11, author = "null")))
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
        assertEquals("put off for everybody since then", Tasks.Part.Coming, part(assignment(1500), submission("new", extension = 900)))
        assertEquals("closed for good", Tasks.Part.Past, part(assignment(800, cutoff = 900), submission("new")))
        assertEquals("closed, but extended", Tasks.Part.Coming, part(assignment(800, cutoff = 900), submission("new", extension = 1500)))
        assertEquals(Tasks.Part.Undated, part(assignment(0), submission("new")))
        assertEquals(Tasks.Part.Later, part(assignment(3000, opens = 2000), submission("new")))
        assertEquals("a test on paper", Tasks.Part.Coming, part(assignment(2000, offline = true), submission("new")))
        assertEquals("a test on paper, written", Tasks.Part.Past, part(assignment(900, offline = true), submission("new")))
        assertEquals("not known is not late", Tasks.Part.Past, part(assignment(900), null))
    }

    private fun summary(total: Int, submitted: Int, waiting: Int, more: String = "") = Parse.submission(
        JSONObject("""{"gradingsummary":{"participantcount":$total,"submissionssubmittedcount":$submitted,"submissionsneedgradingcount":$waiting}$more}"""), false,
    )

    /** The extension sorts the same way (partOf() and isOpen() in tasks.js). */
    @Test fun tasksOfThoseWhoGrade() {
        val now = 1000L
        fun check(why: String, part: Tasks.Part, open: Boolean, a: Assignment, s: Submission?) =
            assertEquals(why, part to open, Task(a, s).let { Tasks.part(it, now) to Tasks.open(it, now) })
        check("works wait", Tasks.Part.Grading, true, assignment(900), summary(22, 20, 5))
        check("works wait before the deadline", Tasks.Part.Grading, true, assignment(2000), summary(22, 3, 1))
        check("works wait after it was closed", Tasks.Part.Grading, true, assignment(800, cutoff = 900), summary(22, 20, 5))
        check("all graded", Tasks.Part.Past, false, assignment(900), summary(22, 20, 0))
        check("the class still has time", Tasks.Part.Coming, false, assignment(2000), summary(22, 3, 0))
        check("no deadline", Tasks.Part.Undated, false, assignment(0), summary(22, 3, 0))
        check("not open yet", Tasks.Part.Later, false, assignment(3000, opens = 2000), summary(22, 0, 0))
        // Somebody can grade and learn in the same course. The numbers win, as in the extension.
        check("both", Tasks.Part.Grading, true, assignment(900), summary(22, 20, 5, ""","lastattempt":{"submission":{"status":"submitted"}}"""))
        // Moodle answered, and there is nothing: whoever only looks at a course, or grades but is in none of its separate groups.
        val nothing = Parse.submission(JSONObject("""{"warnings":[]}"""), false)
        check("neither", Tasks.Part.Coming, false, assignment(2000), nothing)
        check("neither, and over", Tasks.Part.Past, false, assignment(900), nothing)
        // No answer is something else: it may well be the user's own.
        check("no answer", Tasks.Part.Coming, true, assignment(2000), null)
        assertEquals(listOf(Work.Grading, Work.None, Work.Unknown), listOf(summary(1, 1, 0), nothing, null).map { Tasks.work(assignment(900), it) })

        assertEquals("20 / 22 beadva", Tasks.handedIn(assignment(900), Grading(22, 20, 5)))
        assertEquals("20 beadva", Tasks.handedIn(assignment(900), Grading(0, 20, 5)))
        assertEquals("an oral exam", "Nem itt kell beadni", Tasks.handedIn(assignment(900, offline = true), Grading(22, 0, 0)))
        assertEquals(Grading(22, 9, 3), Grading(10, 4, 1) + Grading(12, 5, 2))

        // The oldest first, and what has no deadline last.
        val order = Tasks.parts(listOf(0L, 900L, 800L).map { Task(assignment(it), summary(22, 20, 5)) }, now).single().second.map { it.due }
        assertEquals(listOf(800L, 900L, 0L), order)
    }

    /** What Moodle 5.2 answered to people who teach, with the parts that are not read left out. */
    @Test fun numbersFromTheOverviewOfACourse() {
        fun item(key: String, content: String, alerts: Int = 0) = """{"key":"$key","name":"x","alertlabel":"","alertcount":"$alerts","contentjson":${JSONObject.quote(content)},"extrajson":null}"""
        fun works(value: Int, sentence: String) = item("submissions", """{"value":$value,"datatype":"integer","content":"<strong>$value<\\/strong>$sentence"}""")
        fun row(cmid: Int, vararg items: String, error: Boolean = false) = """{"name":"x","modname":"assign","contextid":1,"cmid":$cmid,"url":"u","haserror":$error,"items":[${(listOf(item("name", """{"hidden":false}""")) + items).joinToString(",")}]}"""
        val actions = """{"content":"x","badge":null}"""
        val rows = listOf(
            row(76, works(2, ", \\u00f6sszesen 4"), item("actions", actions, 2)),
            row(78, works(1, " of 1"), item("actions", actions, 1)),
            row(79, works(0, ", \\u00f6sszesen 4"), item("actions", actions)),
            row(80, works(4, ", \\u00f6sszesen 4"), item("actions", actions, 4)),
            row(81, works(3, ""), item("actions", actions, 1)),
            // Whoever only looks is told the date and their own grade, and a closed one has nothing but its name.
            row(114, item("duedate", """{"timestamp":1798412340}"""), item("Értékelés", """{"value":"-","datatype":"string","content":"-"}""")),
            row(100, error = true),
            // Whoever hands it in.
            row(120, item("submissionstatus", """{"value":"submitted","content":"Beadva"}""")),
        )
        val data = JSONObject("""{"courseid":8,"hasintegration":true,"headers":[],"activities":[${rows.joinToString(",")}]}""")
        fun numbers(cmid: Long) = Parse.grading(Parse.inOverview(data, cmid)!!)
        assertEquals(listOf(Grading(4, 2, 2), Grading(1, 1, 1), Grading(4, 0, 0), Grading(4, 4, 4), Grading(0, 3, 1)), listOf(76L, 78, 79, 80, 81).map(::numbers))
        assertEquals(listOf(null, null, null), listOf(114L, 100, 120).map(::numbers))
        assertEquals("a new assignment, which an old answer does not know", null, Parse.inOverview(data, 500))
        assertEquals("without assignments", null, Parse.inOverview(JSONObject("""{"courseid":8,"hasintegration":false,"headers":[],"activities":[]}"""), 76))
    }

    private fun assignmentWith(more: String) = Parse.assignments(JSONObject("""{"courses":[{"id":1,"fullname":"x","assignments":[{"id":1$more}]}]}""")).single()

    /** The app knows files and texts. Of a time limit only the website lets the clock run. */
    @Test fun whatOnlyTheWebsiteTakes() {
        fun config(plugin: String, value: Int = 1, name: String = "enabled", subtype: String = "assignsubmission") = """{"plugin":"$plugin","subtype":"$subtype","name":"$name","value":"$value"}"""
        fun onSite(vararg configs: String, limit: Int = 0) = assignmentWith(""","timelimit":$limit,"configs":[${configs.joinToString(",")}]""").onSiteOnly
        assertTrue("a time limit", onSite(config("file"), limit = 600))
        assertTrue("a kind of answer from a plugin", onSite(config("file"), config("onenote")))
        assertFalse(onSite(config("file"), config("onlinetext"), config("comments")))
        assertFalse("a kind that is off", onSite(config("file"), config("onenote", 0), config("onenote", name = "wordlimit")))
        assertFalse("a kind of feedback", onSite(config("file"), config("editpdf", subtype = "assignfeedback")))
        assertFalse(onSite())
    }

    /** Moodle sends the site's text along only where the teacher asks for it. */
    @Test fun whatIsAgreedToByHandingIn() {
        assertEquals("Ez a saját munkám.", assignmentWith(""","requiresubmissionstatement":1,"submissionstatement":"<p>Ez a <b>saját</b> munkám.</p>"""").statement)
        assertEquals("", assignmentWith(""","requiresubmissionstatement":1""").statement)
        assertEquals("", assignmentWith(""","requiresubmissionstatement":0,"submissionstatement":"<p>Ez a saját munkám.</p>"""").statement)
    }

    /** An assignment with a scale, with points, without a grade, and from a Moodle that does not say it. */
    @Test fun whetherAnAssignmentGivesAGrade() {
        val list = Parse.assignments(JSONObject("""{"courses":[{"id":1,"fullname":"x","assignments":[{"id":1,"grade":-2},{"id":2,"grade":100},{"id":3,"grade":0},{"id":4}]}]}"""))
        assertEquals(listOf(true, true, false, true), list.map { it.graded })
    }

    /** Moodle tells about an online lesson while it is on. It has begun, so nobody is late with it, and its name is only half a sentence. */
    @Test fun aLessonThatHasBegunIsNoDeadline() {
        val events = Parse.events(JSONObject("""{"events":[
            {"id":1,"name":"Online óra is scheduled for","activityname":"Online óra","modulename":"bigbluebuttonbn","eventtype":"meeting_start","timesort":100},
            {"id":2,"name":"Teszt opens","activityname":"Teszt","modulename":"quiz","eventtype":"open","timesort":200},
            {"id":3,"name":"Dolgozat is due","activityname":"Dolgozat","modulename":"assign","eventtype":"due","timesort":300}]}"""))
        assertEquals(listOf("Online óra" to true, "Teszt opens" to true, "Dolgozat" to false), events.map { it.name to it.opens })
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

    /** Courses with the same picture, whatever the colour. scripts/test-covers.mjs has the same ones. */
    @Test fun coursesWithTheSamePicture() {
        Cover.readSets = { File("src/main/res/raw/cover_sets.json").readText() }
        val own = listOf(21L to "Angol B2", 48L to "Matematika 11.B", 49L to "Magyar nyelv", 51L to "Matek szakkör", 52L to "Angol társalgás").map { (id, name) -> Course(id, name, "", null, 0, 0, false) }
        fun twins(settings: Settings = Settings(), vararg accepted: Set<Long>) = Cover.twins(own, settings, accepted.asList()).map { group -> group.map { it.id.toInt() } }
        val english = listOf(21, 52)
        val maths = listOf(48, 51)
        assertEquals(listOf(english, maths), twins())
        assertEquals(listOf(english), twins(Settings(), setOf(48, 51)))
        assertEquals(emptyList<List<Int>>(), twins(Settings(), setOf(21, 52), setOf(51, 48, 60)))
        assertEquals(listOf(maths), twins(Settings(), setOf(48, 21), setOf(21, 48, 52)))
        assertEquals(listOf(english, listOf(49, 51)), twins(Settings(courses = mapOf(51L to CourseCovers(art = "fizika"), 49L to CourseCovers(art = "fizika")))))
        assertEquals(listOf(english, maths), twins(Settings(courses = mapOf(51L to CourseCovers(ink = 3)))))
        // Our own pictures are all different ones. The other sets are smaller: there some of them are the same.
        val names = (coverSubjects + otherCovers).map { it.subject }
        fun different(set: String) = names.map { Cover.shapesOf(it, Settings(pictures = set)) }.toSet().size
        assertEquals(names.size, different("tankonyv"))
        for (set in Cover.sets.drop(1)) assertTrue(set.id, different(set.id) > 15)
    }

    @Test fun whatIsPutAside() {
        val some = Aside().without(7).without(9).without(7)
        assertEquals(listOf(9L, 7L), some.gone)
        assertEquals(listOf(false, true, false, true), (6L..9L).map(some::isGone))
        val all = some.withoutAllTo(8)
        assertEquals(Aside(8, listOf(9)), all)
        assertEquals(all, all.withoutAllTo(3))
        assertTrue(all.isGone(1))
        val covers = all.copy(same = listOf(setOf(48, 51)))
        assertEquals(some.copy(same = covers.same), covers.withGoneOf(some))
        assertEquals(covers, Aside.from(JSONObject(covers.json().toString())))
        assertEquals(Aside(), Aside.from(JSONObject("""{"gone":4,"same":"x"}""")))
        assertEquals(500, (1L..600).fold(Aside(), Aside::without).gone.size)
    }

    // ---- Themes, covers and codes: scripts/covers.mjs writes what the extension makes of the same things --------

    private fun resource(name: String) = javaClass.getResource("/$name")!!.readText()
    private fun JSONArray.strings() = List(length(), ::getString)

    @Test fun themesHaveTheColoursOfTheExtension() {
        val list = JSONArray(resource("themes.json")).objects()
        assertEquals(builtInThemes.map { it.id }, list.mapNotNull { it.getJSONObject("theme").text("id") })
        for (one in list) {
            val raw = one.getJSONObject("theme")
            val theme = builtInThemes.firstOrNull { it.id == raw.optString("id") } ?: Themes.clean(raw)!!
            assertEquals(raw.toString(), one.getJSONArray("tokens").strings(), Themes.derive(theme).map(Themes::hex))
        }
    }

    @Test fun shortNamesAreThoseOfTheExtension() {
        val given = JSONObject(resource("names.json"))
        val raw = given.getJSONObject("settings")
        val settings = Settings.from(JSONObject().put("courseStyles", raw.getJSONObject("courseStyles")).put("names", raw.getJSONObject("names")))
        val names = settings.namesFor(raw.getJSONArray("cachedCourses").objects().associate { it.getLong("id") to it.getString("title") })
        val cases = given.getJSONArray("cases").let { List(it.length(), it::getJSONArray) }.map { it.strings() }
        assertTrue(cases.size > 15)
        for ((from, to) in cases) assertEquals("\"$from\"", to, names.say(from))
        for ((from) in cases) assertEquals(from, Settings().namesFor(emptyMap()).say(from))
        // Where the number of the course is known, two with the same title have their own names.
        assertEquals(listOf("Egyik", "Másik", "Régi kémia", "Fizika"), listOf(4L to "Osztályközösség", 5L to "Osztályközösség", 7L to "Kémia", 2L to "Fizika").map { (id, title) -> names.course(id, title) })
        assertTrue(names.fits("matek", "Matematika 11.B 2025/2026 (1. félév)", 1) && names.fits("11.b", "Matematika 11.B 2025/2026 (1. félév)", 1))
        assertFalse(names.fits("töri", "Fizika", 2))
        // In a teacher's HTML the addresses stay.
        assertEquals("<a title=\"Minta Anna\" href=\"/x?n=C++\">Anna néni</a>, <b>cpp</b>", names.inHtml("<a title=\"Minta Anna\" href=\"/x?n=C++\">Minta&nbsp;Anna</a>, <b>C++</b>"))
    }

    @Test fun onlyUsableNamesAreKept() {
        val raw = mapOf(" Minta  Tanárnő Dr. " to " Tanárnő ", "ab" to "x", "Üres név" to "", "Ugyanaz" to "Ugyanaz", "Szám" to 5)
        assertEquals(mapOf("Minta Tanárnő Dr." to "Tanárnő"), Names.clean(raw))
        assertEquals(300, Names.clean((1..400).associate { "Név $it" to "x" }).size)
        val mine = Settings(names = mapOf("Minta Anna" to "Anna"), courses = mapOf(24L to CourseCovers(name = "Hálózat"), 7L to CourseCovers(ink = 2)))
        assertEquals(mine, Settings.from(JSONObject(mine.json().toString())))
        // A look is for others, so it has no names; and one that arrives leaves the user's own where they are.
        val code = ShareCode.decode(mine.share(original = false)).toString()
        assertFalse(code.contains("Anna") || code.contains("Hálózat"))
        assertEquals(CourseCovers("zene", 5, "Hálózat"), mine.receive(SETUP_CODE).settings.courses.getValue(24))
        // A full backup of the extension brings them along.
        val backup = ShareCode.encode("setup", JSONObject("""{"settings":{},"courses":{"24":{"name":"Háló"},"9":{"name":"Kilences"}},"names":{"Minta Béla":"Béla"}}"""))
        with(mine.receive(backup).settings) {
            assertEquals(listOf("Háló", null, "Kilences"), listOf(24L, 7L, 9L).map { courses.getValue(it).name })
            assertEquals(mapOf("Minta Anna" to "Anna", "Minta Béla" to "Béla"), names)
        }
    }

    @Test fun reportsTellNothingAboutTheUser() {
        val midnight = builtInThemes.first { it.id == "midnight" }
        val report = Report.text("9.8.7", "Android 14, Minta X1", midnight, original = true)
        assertEquals("Mi történt?\n\n\nMit csináltál előtte?\n\n\nBetterMoodle 9.8.7 (Android)\nAndroid 14, Minta X1\nNyelv: hu-HU\nKinézet: Éjfél, eredeti", report)
        assertEquals("Kinézet: saját téma", Report.text("1", "x", midnight.copy(id = "sajat-1", name = "Minta Anna témája"), original = false).lines().last())
        val address = Report.address("a & b = 1 + 2 #3\nő")
        assertEquals("https://github.com/CsPS0/BetterMoodle/issues/new?body=a%20%26%20b%20%3D%201%20%2B%202%20%233%0A%C5%91", address)
    }

    @Test fun everySetHasEveryPicture() {
        Cover.readSets = { File("src/main/res/raw/cover_sets.json").readText() }
        val names = (coverSubjects + otherCovers).map { it.subject }.toSet()
        assertEquals(listOf("tankonyv", "allatok", "vilagur", "formak"), Cover.sets.map { it.id })
        val drawings = JSONArray(Cover.readSets()).objects().map { it.getJSONObject("art") }
        for ((set, raw) in Cover.sets.drop(1).zip(drawings)) {
            assertEquals(set.id, names, set.art.keys)
            for ((name, shapes) in set.art) assertEquals("${set.id} $name", raw.getJSONArray(name).length(), shapes.size)
            // The app reads its own pictures without the checks for those of others, so here they have to pass them.
            assertEquals(set.id, Settings.pictures(raw), set.art)
        }
        assertEquals("allatok", Settings().receive(Settings(pictures = "allatok").share(original = false)).settings.pictures)
    }

    @Test fun coverStylesPaintLikeTheExtension() {
        val given = JSONObject(resource("covers.json"))
        val paths = given.getJSONArray("paths").strings()
        val styles = given.getJSONArray("styles").objects()
        assertEquals(styles.map { it.getString("id") to it.getString("name") }, coverStyles.map { it.id to it.name })
        val numbers = Regex("-?\\d+(\\.\\d+)?")
        fun numbers(d: String) = numbers.findAll(d).map { it.value.toFloat() }.toList()
        for ((style, one) in coverStyles.zip(styles)) {
            val inks = one.getJSONArray("inks").strings().map { Themes.colour(it)!! }
            val plate = one.optJSONArray("plate")?.strings() ?: listOf("#ffffff", "#12201f")
            assertEquals(style.id, plate, style.plate(inks).toList().map(Themes::hex))
            val drawings = one.getJSONObject("drawings")
            for (art in drawings.keys()) {
                val layers = style.draw(inks, coverSubjects.first { it.subject == art }.shapes)
                val expected = drawings.getJSONArray(art).let { List(it.length(), it::getJSONArray) }
                assertEquals("${style.id} $art", expected.size, layers.size)
                layers.zip(expected).forEachIndexed { i, (l, e) ->
                    val where = "${style.id} $art $i"
                    assertEquals(where, numbers(paths[e.getInt(0)]), numbers(l.path))
                    assertEquals(where, e.getString(1), Themes.hex(l.colour))
                    listOf(l.width, l.alpha, l.dx, l.dy).forEachIndexed { n, value -> assertEquals("$where $n", e.getDouble(n + 2), value.toDouble(), 0.001) }
                    assertEquals(where, e.getString(6).split(' ').filter { it.isNotEmpty() }.map { it.toFloat() }, l.dash?.toList().orEmpty())
                }
            }
        }
    }

    @Test fun codesOfTheExtension() {
        val theme = Settings().receive("Nézd meg:\n  $THEME_CODE  ")
        assertEquals("Téma hozzáadva: Őszi erdő", theme.message)
        with(theme.settings) {
            assertEquals(themes.single().id, this.theme)
            assertFalse(auto)
            assertEquals("Példa", themes.single().author)
            assertTrue(themes.single().dark)
            assertEquals(mapOf("--danger" to 0xFF8A73), themes.single().tokens)
        }

        val mine = Settings(start = "tasks", tabNames = false, themes = theme.settings.themes)
        val look = mine.receive(SETUP_CODE)
        assertEquals(false, look.original)
        with(look.settings) {
            assertEquals(listOf("sajat-erdo1", "papir", "tabla", "csomag-proba1", "oszi"), listOf(this.theme, light, dark, cover, inks))
            assertFalse(coverNames)
            assertEquals(2, themes.size)
            assertEquals("tasks", start) // how the app works stays as it was
            assertFalse(tabNames)
            assertEquals(mapOf(24L to CourseCovers("zene", 5)), courses)
            assertEquals(listOf(Shape(2, "M20 60h60v60h-60z"), Shape(4, "M20 60L80 120", 4f)), packs.single().art["matek"])
            assertEquals(8, packs.single().inks!!.size)
        }
        // The second time it takes the place of the first.
        assertEquals(look.settings, look.settings.receive(SETUP_CODE).settings)
        // Into the phone's storage and back, and on to somebody else.
        assertEquals(look.settings, Settings.from(JSONObject(look.settings.json().toString())))
        val other = Settings().receive(look.settings.share(original = true))
        assertEquals(true, other.original)
        assertEquals(look.settings.themes.filter { it.id == "sajat-erdo1" }, other.settings.themes)
        assertEquals(look.settings.packs, other.settings.packs)
        assertEquals("home", other.settings.start)
    }

    @Test fun codesThatWouldHarm() {
        fun covers(art: String) = Settings().receive("{\"kind\":\"covers\",\"pack\":{\"style\":\"kreta\",\"art\":{$art}}}").settings.packs.single().art
        // The same numbers as in scripts/test-covers.mjs.
        for ((path, far) in listOf(
            "M0 0h10v10z" to 34.142, "m10 0-10 0 5,5" to 27.071, "M0 0C0 10 10 10 10 0S20-10 20 0" to 60.0, "M0 0Q5 5 10 0T20 0" to 28.284, "M0 0a5 5 0 0110 0" to 41.416,
            "M0 0A1000 .001 0 0 1 0 100" to 314159365.359, "M1000 0" + "L0 0z".repeat(1000) to 2001000.0, "M0 0" + "h999h-999".repeat(500) to 999000.0,
        )) assertEquals(path.take(40), far, PathTravel.of(path), 0.01)
        for (wrong in listOf("M0 0L5", "M0 0a5 5 0 2 1 1 1", "M0 0L5 5 .", "M0 0z5")) assertEquals(wrong, Double.POSITIVE_INFINITY, PathTravel.of(wrong), 0.0)
        // Dashes along a line of millions, or endless paths, would stop the phone for seconds.
        val bad = listOf("M0 0Q1500000 1 3000000 0", "M0 0" + "L999 0L0 0".repeat(500), "M1000 0" + "L0 0z".repeat(1000), "M0 0" + "h999".repeat(900), "M0 0L-99.5-20.25")
        assertEquals(listOf(bad.last()), covers("\"matek\":[${bad.joinToString { "[2,\"$it\"]" }}]").getValue("matek").map { it.path })
        assertEquals(3, covers("\"fizika\":[${List(60) { "[2,\"M0 0${"L10 20".repeat(900)}\"]" }.joinToString()}]").getValue("fizika").size)
        // Text that nobody can see.
        val black = Themes.TOKENS.joinToString { "\"$it\":\"#000000\"" }
        assertTrue(Settings().receive("{\"kind\":\"theme\",\"theme\":{\"bg\":\"#101820\",\"accent\":\"#fee715\",\"tokens\":{$black}}}").settings.themes.single().tokens.isEmpty())
        assertEquals(0x203040, Themes.pageColour(0x203040, 0xF4F4F5))
        assertTrue(Themes.contrast(Themes.pageColour(0xF4F4F5, 0xF4F4F5), 0xF4F4F5) >= 3)
        // A code brings at most 40 of them, wherever they stand in it.
        val hundred = List(100) { "{\"id\":\"sajat-bbbb$it\",\"name\":\"T$it\",\"bg\":\"#101820\",\"accent\":\"#fee715\"}" }.joinToString()
        val setup = Settings().receive("{\"kind\":\"setup\",\"settings\":{\"customThemes\":[$hundred]},\"themes\":[$hundred]}").settings
        assertEquals(40, setup.themes.size)
        // What the user has stays, however much it is.
        val many = Settings(themes = List(60) { ThemeSpec("sajat-aaaa$it", "Téma $it", true, 0, 0xFFFFFF) })
        assertEquals(60, Settings.from(many.json()).themes.size)
        assertEquals(59, many.without(many.themes[3].copy(name = "Más")).themes.size)
    }

    @Test fun badCodes() {
        fun refused(text: String) = try {
            Settings().receive(text).message
        } catch (e: CodeException) {
            e.message
        }
        assertEquals("Illessz be egy kódot.", refused("  "))
        assertEquals("Ez nem BetterMoodle-kód. A kódok így kezdődnek: BM1-", refused("helló"))
        val broken = "A kód hiányos vagy sérült. Másold ki újra az egészet."
        assertEquals(broken, refused(THEME_CODE.dropLast(20)))
        assertEquals(broken, refused("BM1-A"))
        assertEquals("Ebben nincs BetterMoodle-téma, borítócsomag vagy beállítás.", refused("{\"a\":1}"))
        assertEquals("Ebben nincs BetterMoodle-téma, borítócsomag vagy beállítás.", refused("{\"a\":" + "[".repeat(100_000)))
        assertEquals("Ebből a témából hiányoznak a színek.", refused("{\"kind\":\"theme\",\"theme\":{\"bg\":\"red\"}}"))
        assertEquals("Ebben a csomagban nincs használható rajz vagy szín.", refused("{\"kind\":\"covers\",\"pack\":{\"art\":{\"matek\":[[2,\"url(x)\"]]}}}"))
        assertEquals("A kiegészítők csak a böngészőbővítményben működnek.", refused("{\"kind\":\"plugin\",\"code\":\"\"}"))
        assertEquals("A kód túl nagy.", refused(ShareCode.encode("theme", JSONObject().put("x", " ".repeat(2_000_000)))))
        // Wrong kinds of values change nothing.
        val odd = Settings().receive("{\"kind\":\"setup\",\"settings\":{\"theme\":5,\"themeAuto\":\"igen\",\"customAccent\":\"red\",\"coverStyle\":\"<b>\"},\"themes\":[1,null,{}],\"packs\":{},\"courses\":{\"24\":{\"colour\":9}}}")
        assertEquals(Settings(), odd.settings)
    }

    private companion object {
        const val THEME_CODE = "BM1-LY5dDoIwEISvYsbXklAQIT2FV1jb5UewJKUkRsId9Biew3Avs8SnTb7JfLML-s47GMSW7wz1v2ZBJ3SiG8WEgxs1FDxJhO01PbsDB7e9oUBzbMcAg8v3MziCwrWBwVGTzlMLhWkONVkpHrNSO53LCj-igDrn0p3FYi37HXFKp6KCQt0NgwBblGkmXkehh4lhZoU49uwn-TNJHPmGw66rKypzrOv6Aw"
        const val SETUP_CODE = "BM1-7VM7jtswEL2KMWopgNTXULdBmgAOsEBKQ8VIoj4RLQokZeza0B2SY6TOERZ7r2Boa7HY9KnScMg3H857HF5hHKYGCrDSLTMwsm6YOgvFFVwvT5J8-B1dKE2jBbAb-rA4DUWLyso7chi63kEBM86D2cI-oxmhAIeVQmBQL9bp00Ndy4lC35BP3e2ktL6FT6Oens_k12dpvrlnRX3UVp-wC2ejKxSb88s0WihA28uwQQespLJv7bXa3-ZQzWhhvbdmoTheYWj-4jehJ_36w16GnTTN609ggIvrtYECHl9-qYa4VNRzIFDEvCbdFtNiTYlBlItGxCSBfKKLgzaWeZNRlY15IDkm6R4YtINSBNRpziOq23jJnFlIWD3KyT9FGDY4ddL4cu0e8xjWtWQwYz2-Y_JRoTuXR_Pyu8L3NKjju6qjkY58gxfyeIRAiCiKiUBANkloRzZNaUc2IzYB2TyHkv3P-Wc5JQM0jkbihE6O9GARg68R32W8z_g5432Y8QsVTzb8sOc7EXFgSVn6qan1Yqz0gxUltPqScJGT9H9I6cVAka4Mnsi7AWJd1z8"
    }
}
