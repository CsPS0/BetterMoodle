package io.github.csps0.bettermoodle

import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import org.json.JSONArray
import org.json.JSONObject
import java.net.InetSocketAddress
import java.net.URLDecoder
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.time.ZoneId
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/** A small Moodle on localhost. Answers follow the return structures in Moodle's own source. */
class FakeMoodle : AutoCloseable {
    class Call(val function: String, val params: Map<String, String>, val userAgent: String)

    private val server = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    private val pool = Executors.newCachedThreadPool()
    val site = "http://127.0.0.1:${server.address.port}/moodle"
    val calls = CopyOnWriteArrayList<Call>()
    val answers = mutableMapOf<String, (Map<String, String>) -> String>()
    var upload = """[{"itemid":77,"filename":"a.txt"}]"""
    val uploadBodies = CopyOnWriteArrayList<String>()
    val uploadBody get() = uploadBodies.joinToString("")
    var file = "file body" to "text/plain"
    @Volatile var token = "good"
    /** The answer of the place where new versions are asked for, and how often that happened. */
    var release = tagged("0.0.1")

    /** GitHub's answer about a version, whose tag begins with a v. */
    fun tagged(version: String) = """{"tag_name":"v$version"}"""
    val releases get() = "http://127.0.0.1:${server.address.port}/releases"
    val releaseCalls = AtomicInteger()
    val logins = AtomicInteger()
    /** What happens between a sign-in and its answer. */
    @Volatile var beforeLogin: () -> Unit = {}
    /** The courses where the user grades. Whoever asks for the assignments of these gets no others. */
    @Volatile var grades = emptySet<Int>()
    private fun ofGrades(answer: String) = runCatching { JSONObject(answer).getJSONArray("courses") }.getOrNull()
        ?.let { all -> JSONObject().put("courses", JSONArray((0 until all.length()).map(all::getJSONObject).filter { it.getInt("id") in grades })).put("warnings", JSONArray()).toString() } ?: answer

    /** The user got more time. Moodle tells that among their own events of the days asked for, with little about each, and leaves the new day out of the list of deadlines. */
    fun moreTime(vararg events: Pair<Int, String>) {
        val known = events.toMap()
        answers["core_calendar_get_calendar_events"] = { p ->
            val days = (p["options[timestart]"]?.toLong() ?: 0)..(p["options[timeend]"]?.toLong() ?: Long.MAX_VALUE)
            known.filterValues { JSONObject(it).getLong("timesort") in days }.keys.joinToString(",", """{"events":[{"id":1,"name":"Fogorvos","eventtype":"user","modulename":null,"timestart":1}""", """],"warnings":[]}""") { """,{"id":$it,"name":"x","eventtype":"extension","modulename":"assign","timestart":1}""" }
        }
        answers["core_calendar_get_calendar_event_by_id"] = { """{"event":${known.getValue(it.getValue("eventid").toInt())},"warnings":[]}""" }
    }

    /** The notifications that were marked as read. */
    val read = CopyOnWriteArrayList<String>()

    init {
        server.executor = pool
        server.createContext("/moodle/login/token.php") { x ->
            val p = form(x)
            logins.incrementAndGet()
            beforeLogin()
            x.reply(
                if (p["password"] == "jo") """{"token":"$token","privatetoken":"private"}"""
                else """{"error":"Invalid login, please try again","errorcode":"invalidlogin","stacktrace":null,"debuginfo":null,"reproductionlink":null}""",
            )
        }
        server.createContext("/moodle/webservice/rest/server.php") { x ->
            val p = form(x)
            val f = p["wsfunction"].orEmpty()
            calls += Call(f, p, x.requestHeaders.getFirst("User-Agent").orEmpty())
            x.reply(
                if (p["wstoken"] != token) """{"exception":"core\\exception\\moodle_exception","errorcode":"invalidtoken","message":"Invalid token"}"""
                else answers[f]?.invoke(p)?.let { if (p["capabilities[0]"] == "mod/assign:grade") ofGrades(it) else it } ?: """{"exception":"x","errorcode":"accessexception","message":"Access control exception"}""",
            )
        }
        server.createContext("/moodle/webservice/upload.php") { x ->
            uploadBodies += x.requestBody.readBytes().decodeToString()
            x.reply(upload)
        }
        server.createContext("/moodle/webservice/pluginfile.php") { x ->
            if (x.requestURI.query.orEmpty().contains("token=$token")) x.reply(file.first, file.second)
            else x.reply("""{"error":"Invalid token","errorcode":"invalidtoken"}""")
        }
        server.createContext("/releases") { x -> releaseCalls.incrementAndGet(); x.reply(release) }
        server.start()
    }

    private fun form(x: HttpExchange) = x.requestBody.readBytes().decodeToString().split('&').filter { it.isNotEmpty() }.associate {
        URLDecoder.decode(it.substringBefore('='), "UTF-8") to URLDecoder.decode(it.substringAfter('='), "UTF-8")
    }

    private fun HttpExchange.reply(text: String, type: String = "application/json; charset=utf-8") {
        val bytes = text.toByteArray()
        responseHeaders.add("Content-Type", type)
        sendResponseHeaders(200, bytes.size.toLong())
        responseBody.use { it.write(bytes) }
    }

    override fun close() {
        server.stop(0)
        pool.shutdownNow()
    }

    /** A term in progress for the screens to show. */
    fun fill() = apply {
        fun at(days: Long, hour: Int, minute: Int = 0) =
            LocalDate.now().plusDays(days).atTime(LocalTime.of(hour, minute)).atZone(ZoneId.systemDefault()).toEpochSecond()
        // These numbers give the courses four different covers, the same ones as in the website's other pictures.
        val names = mapOf(48 to "Matematika 11.B", 49 to "Magyar nyelv és irodalom", 24 to "Hálózati ismeretek gyakorlat", 21 to "Angol B2")
        fun event(id: Int, name: String, course: Int, time: Long, module: String = "assign") =
            """{"id":$id,"name":"$name határideje","activityname":"$name","modulename":"$module","eventtype":"${if (module == "quiz") "close" else "due"}","instance":$id,"timestart":$time,"timesort":$time,
            "overdue":${time * 1000 < System.currentTimeMillis()},"course":{"id":$course,"fullname":"${names[course]}"},"url":"$site/mod/$module/view.php?id=${100 + id}"}"""
        val events = listOf(
            event(9, "Olvasónapló: Az ember tragédiája", 49, at(-2, 23, 59)), event(1, "3. házi feladat: másodfokú egyenletek", 48, at(1, 23, 59)),
            event(2, "Packet Tracer labor, VLAN-ok és trunk portok beállítása", 24, at(1, 20)), event(3, "Unit 5 vocabulary test", 21, at(3, 10, 15), "quiz"),
            event(4, "Beszámoló beadása", 24, at(6, 23, 59)), event(5, "Témazáró gyakorló", 48, at(9, 8), "quiz"),
        )
        answers["core_webservice_get_site_info"] = {
            val functions = listOf(
                "mod_assign_save_submission", "mod_forum_get_forum_discussions", "mod_forum_add_discussion_post", "message_popup_get_popup_notifications",
                "core_message_mark_all_notifications_as_read", "core_message_mark_notification_read", "gradereport_user_get_grade_items",
                "gradereport_overview_get_course_grades", "mod_supervideo_get_playback_data", "core_course_get_courses_by_field",
                "core_group_get_activity_allowed_groups", "core_calendar_get_calendar_events", "core_calendar_get_calendar_event_by_id",
            ).joinToString(",") { """{"name":"$it","version":"1"}""" }
            """{"sitename":"Minta Gimnázium","firstname":"Anna","fullname":"Minta Anna","userid":5,"version":"2024100700.00","downloadfiles":1,"uploadfiles":1,"functions":[$functions]}"""
        }
        answers["core_enrol_get_users_courses"] = {
            val now = System.currentTimeMillis() / 1000
            names.entries.mapIndexed { i, (id, name) ->
                """{"id":$id,"fullname":"$name","shortname":"KURZUS-$id","progress":${listOf("62.5", "null", "30", "100")[i]},"enddate":0,"lastaccess":${now - i * 5000},"isfavourite":${i == 2}}"""
            }.plus("""{"id":2,"fullname":"Matematika 10.B","shortname":"MAT10","progress":100,"enddate":1000,"lastaccess":900,"isfavourite":false}""").joinToString(",", "[", "]")
        }
        answers["core_course_get_courses_by_field"] = { p ->
            val teachers = mapOf("48" to listOf("Dr. Mintané Teszt Katalin"), "24" to listOf("Tanár Éva", "Dr. Mintané Teszt Katalin"))
            p["value"].orEmpty().split(',').joinToString(",", "{\"courses\":[", "],\"warnings\":[]}") { id ->
                """{"id":$id,"contacts":[${teachers[id].orEmpty().joinToString(",") { "{\"id\":7,\"fullname\":\"$it\"}" }}]}"""
            }
        }
        answers["core_calendar_get_action_events_by_timesort"] = { """{"events":[${events.joinToString(",")}],"firstid":1,"lastid":9}""" }
        answers["core_calendar_get_calendar_events"] = { """{"events":[],"warnings":[]}""" }
        answers["core_calendar_get_calendar_monthly_view"] = { p ->
            val month = YearMonth.of(p.getValue("year").toInt(), p.getValue("month").toInt())
            val days = (1..month.lengthOfMonth()).joinToString(",") { d ->
                val midnight = month.atDay(d).atStartOfDay(ZoneId.systemDefault())
                val e = if (d % 6 == 0) event(200 + d, "Beadandó $d", names.keys.elementAt(d % 4), midnight.withHour(23).withMinute(59).toEpochSecond()) else ""
                """{"mday":$d,"timestamp":${midnight.toEpochSecond()},"events":[$e]}"""
            }
            """{"weeks":[{"prepadding":[],"days":[$days]}]}"""
        }
        answers["core_course_get_contents"] = {
            """[{"id":1,"name":"Általános","summary":"<p>Üdv a kurzusban! A <a href=\"$site/mod/page/view.php?id=33\">követelmények</a> itt vannak.</p>","modules":[
              {"id":31,"name":"Közlemények","modname":"forum","instance":3,"uservisible":true,"visible":1,"url":"$site/mod/forum/view.php?id=31"},
              {"id":32,"name":"Tanmenet","modname":"resource","instance":4,"uservisible":true,"visible":1,"completion":1,"completiondata":{"state":0},"contents":[{"type":"file","filename":"tanmenet_2026.pdf","filepath":"/","filesize":482133,"fileurl":"$site/webservice/pluginfile.php/9/mod_resource/content/1/tanmenet_2026.pdf?forcedownload=1","timemodified":5,"mimetype":"application/pdf"}]}]},
              {"id":2,"name":"2. hét: VLAN-ok","summary":"","modules":[
              {"id":41,"name":"Óravideó: VLAN alapok","modname":"supervideo","instance":5,"uservisible":true,"visible":1,"completion":2,"completiondata":{"state":1}},
              {"id":102,"name":"Packet Tracer labor, VLAN-ok és trunk portok beállítása","modname":"assign","instance":2,"uservisible":true,"visible":1,"url":"$site/mod/assign/view.php?id=102","dates":[{"label":"Határidő:","timestamp":${at(1, 20)}}],"completion":2,"completiondata":{"state":0}},
              {"id":43,"name":"Labor fájlok","modname":"folder","instance":6,"uservisible":true,"visible":1,"contents":[{"type":"file","filename":"kiindulas.pkt","filepath":"/","filesize":90211,"fileurl":"$site/webservice/pluginfile.php/8/a.pkt","timemodified":1},{"type":"file","filename":"feladatlap.docx","filepath":"/leiras/","filesize":31000,"fileurl":"$site/webservice/pluginfile.php/8/b.docx","timemodified":1}]},
              {"id":44,"name":"Cisco dokumentáció","modname":"url","instance":7,"uservisible":true,"visible":1,"contents":[{"type":"url","fileurl":"https://example.org/vlan"}]},
              {"id":45,"name":"Témazáró teszt","modname":"quiz","instance":8,"uservisible":false,"visible":1,"availabilityinfo":"Elérhető <strong>január 12-től</strong>"}]}]"""
        }
        answers["mod_assign_get_assignments"] = {
            """{"courses":[{"id":24,"fullname":"Hálózati ismeretek gyakorlat","assignments":[{"id":2,"cmid":102,"name":"Packet Tracer labor","intro":"<p>Állítsd be a két kapcsolót a feladatlap szerint, majd add be a <strong>.pkt</strong> fájlt.</p>","introattachments":[{"filename":"feladatlap.pdf","fileurl":"$site/webservice/pluginfile.php/7/f.pdf","filesize":120000,"mimetype":"application/pdf","timemodified":3}],"duedate":${at(1, 20)},"cutoffdate":0,"allowsubmissionsfromdate":0,"submissiondrafts":0,"teamsubmission":0,
              "configs":[{"plugin":"file","subtype":"assignsubmission","name":"enabled","value":"1"},{"plugin":"file","subtype":"assignsubmission","name":"maxfilesubmissions","value":"3"},{"plugin":"file","subtype":"assignsubmission","name":"maxsubmissionsizebytes","value":"10485760"},{"plugin":"file","subtype":"assignsubmission","name":"filetypeslist","value":".pkt,.pdf"}]},
              {"id":4,"cmid":104,"name":"Beszámoló beadása","duedate":${at(6, 23, 59)}},{"id":21,"cmid":121,"name":"Alhálózatok számolása","duedate":${at(-30, 20)},"cutoffdate":${at(-29, 20)}},
              {"id":22,"cmid":122,"name":"Portfólió","duedate":0}]},
              {"id":48,"fullname":"Matematika 11.B","assignments":[{"id":1,"cmid":101,"name":"3. házi feladat: másodfokú egyenletek","duedate":${at(1, 23, 59)}},
              {"id":23,"cmid":123,"name":"2. házi feladat","duedate":${at(-6, 23, 59)}},{"id":24,"cmid":124,"name":"1. házi feladat","duedate":${at(-13, 23, 59)}},{"id":25,"cmid":125,"name":"Nyári feladatsor","duedate":${at(-400, 12)}},
              {"id":26,"cmid":126,"name":"Papíros dolgozat","duedate":${at(-20, 10)},"nosubmissions":1}]},
              {"id":49,"fullname":"Magyar nyelv és irodalom","assignments":[{"id":9,"cmid":109,"name":"Olvasónapló: Az ember tragédiája","duedate":${at(-2, 23, 59)}},
              {"id":27,"cmid":127,"name":"Tavaszi esszé","allowsubmissionsfromdate":${at(20, 8)},"duedate":${at(40, 23, 59)}}]}]}"""
        }
        answers["mod_assign_get_submission_status"] = status@{ p ->
            fun state(status: String, more: String = "") = """{"lastattempt":{"submission":{"status":"$status","plugins":[]},"canedit":true,"locked":false,"gradingstatus":"${if (more.isEmpty()) "notgraded" else "graded"}"}$more}"""
            when (p["assignid"]) {
                null, "2" -> Unit
                "24", "25" -> return@status state("submitted", ""","feedback":{"gradefordisplay":"5,00&nbsp;/&nbsp;5,00","plugins":[]}""")
                "23" -> return@status state("submitted")
                "4" -> return@status state("draft")
                else -> return@status state("new")
            }
            """{"lastattempt":{"submission":{"status":"new","plugins":[{"type":"file","fileareas":[{"area":"submission_files","files":[{"filename":"labor_v1.pkt","fileurl":"$site/webservice/pluginfile.php/6/labor_v1.pkt","filesize":88000,"timemodified":4}]}]}]},"canedit":true,"locked":false,"gradingstatus":"notgraded"}}"""
        }
        answers["message_popup_get_popup_notifications"] = {
            val now = System.currentTimeMillis() / 1000
            """{"notifications":[{"id":1,"subject":"Tanár Éva értékelte a feladatodat","fullmessagehtml":"<p>A Beszámoló értékelése elkészült.</p>","timecreated":${now - 4000},"read":${"1" in read},"contexturl":"$site/mod/assign/view.php?id=102"},
            {"id":2,"subject":"Új bejegyzés: Elmarad a pénteki óra","fullmessagehtml":"","timecreated":${now - 200000},"read":true,"contexturl":null}],"unreadcount":1}"""
        }
        answers["core_message_mark_notification_read"] = { read += it["notificationid"]!!; """{"notificationid":1,"warnings":[]}""" }
        answers["core_message_mark_all_notifications_as_read"] = { read += "1"; "true" }
        answers["gradereport_user_get_grade_items"] = {
            """{"usergrades":[{"courseid":24,"gradeitems":[{"itemname":"1. labor","itemtype":"mod","gradeformatted":"5,00","rangeformatted":"1–5","percentageformatted":"100 %","feedback":"<p>Szép munka!</p>"},{"itemname":"Beszámoló","itemtype":"mod","gradeformatted":"-","rangeformatted":"1–5"},{"itemname":null,"itemtype":"course","gradeformatted":"4,67","percentageformatted":"92 %"}]}]}"""
        }
        answers["mod_supervideo_get_playback_data"] = { """{"content":{"type":"drive","fileurl":"https://drive.google.com/file/d/1abcDEF/preview"}}""" }
        answers["mod_forum_get_forum_discussions"] = { """{"discussions":[{"id":900,"discussion":90,"name":"Elmarad a pénteki óra","userfullname":"Tanár Éva","message":"<p>x</p>","timemodified":1000,"numreplies":2,"numunread":1}]}""" }
    }
}
