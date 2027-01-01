# Changelog

Each release's section below is also used as its GitHub release notes (`release.yml` reads the section whose heading matches the tag's version).

## 1.5.1

- **Android:** the app can now update itself from the new-version card on **Kezdőlap**, verifying the downloaded APK's SHA-256 checksum, package id, version code and signing certificates before handing it to Android's installer. Nothing is downloaded until you tap **Frissítés**. 1.5.0 has no such button yet, so this version is installed from the release page once more; later ones from inside the app. Your sign-in stays.

## 1.5.0

### What's new

**Android: remove the old app once, before you install this version.** Version 1.4.0 was signed with a throwaway key, so this one cannot be installed over it. Removing it also removes its sign-in and settings. Later updates install over the app.

**The extension is for teachers too.** What you see depends on what you may do in each course, so if you teach in one and learn in another, both are right. Students see what they saw before.

- **Editing.** The **Szerkesztés** switch is back at the top of your courses, and edit mode has BetterMoodle's look: adding, moving, hiding, copying and deleting, the dialogs, and **Tömeges műveletek** for changing several activities at once.
- **Blocks.** **Blokkok**, beside the bell, opens Moodle's panel on the right, where you can also add blocks.
- **Grading.** Assignments that you grade have a **Javítás** button in place of **Beadás**, with numbers beside it: "20 / 22 beadva, 5 javításra vár". It opens the list of the works.
- **Feladatok** starts with what waits for your grades, the earliest deadline first. The first five are on the dashboard as well (in the textbook look, on Moodle 5.1 or newer), those of courses that have ended last.
- **Szerepváltás**, at the bottom of the menu, shows a course as a student sees it. **Vissza a szerepembe** brings you back.
- The table of works, the gradebook, the full-screen grading page, the quiz editor and the quiz results are readable in every theme. The top of the big tables stays in view while you scroll, and in the gradebook the names do too.
- Plugins such as the reminders only count the assignments that you hand in yourself, not those that you grade.

### The pages of teachers

- Every page for teaching has the same low header with the cover, the way back to the course and the name of the page, so more of the table or form fits on the screen.
- Settings are in cards, section by section, and the marks for help and for required fields no longer shout.
- The table of works, the gradebook, participants, logs and quiz results are cards with thin lines. Their selectors and buttons are in one line, and the bars of letters take one line each.
- Rubrics and marking guides are drawn as tables that you can read, on their own page and beside the work you are grading.
- The quiz editor, the question bank, the window for choosing a question type, groups, badges, reports and **Szerepváltás** were redesigned the same way, in both looks.
- On a phone these pages no longer reach over the edge of the screen; wide tables scroll by themselves.
- On a phone every letter of the name filter can be reached. The last ones were outside of the screen.
- Grading a whole forum fills the screen. The menu on the left covered the students' posts.
- A grade typed into the table of works and not saved yet is readable: it was white on orange.
- In Firefox the tabs of a course no longer hide under **Tovább** on narrow screens.

### For substitute teachers

For those who grade and look after a course but may not edit it, or may do only a part of that.

- Every page of such a course is laid out as it is for its teacher: the rows of selectors, the bar at the bottom, the dialogs, and **Blokkok** beside the bell where the page has blocks.
- An assignment on the course's page offers only what you may do. **Leadott munkák** opens the works that you can see but not grade. Where the groups are separate and you are in none, Moodle's reason stands there in place of **Beadás**.
- **Feladatok** names the courses whose assignments Moodle does not show you because you are in no group. They were missing without a word.
- Assignments that you can neither grade nor hand in are no longer among your own tasks and deadlines there.
- Assignments without works say **Nincs leadott munka**. Moodle counts "0 / 4 beadva" for an oral exam too, where nobody hands in anything.
- The small window for grading one answer of a quiz has no menu in it any more, and fits a phone.
- **Szerepváltás** showed up on one page for people who may not switch roles.
- A course that you only came across, or where your time is over, no longer gets into the menu.

### For administrators

**Whoever runs the Moodle site can use the extension too.** This also goes for managers and course creators. Nobody gets a link that Moodle would not give them.

- **Webhely kezelése** and **Minden kurzus** are in the menu and in the quick search. Until now the only way to the site administration was to type its address.
- **Új kurzus** and **Kurzusok kezelése** are on the page of your own courses, if you may use them.
- When you are signed in as another user, a line at the top says who you are and takes you back. Meanwhile the plugins rest, nothing of that user's is kept in your browser, and neither **Feladatok** nor a course's page opens anything by itself, because Moodle would count it as that user's visit.
- The dashboard and the profile that everybody starts with can be arranged again, and reset for everybody.
- Updating Moodle: the page has no menu that leads away, fits the window, and shows each step as it is done.
- What Moodle writes at the bottom of a page for developers is there again.
- The settings of assignments, external tools and other activities have the tabs and the search of the administration again.
- Errors that Moodle prints outside of the page are no longer under the menu, and some tables, tabs and buttons are no longer white in a dark theme.
- The courses in the lists of the administration no longer turn up under your own.

### Fixed

- The loading screen of 1.4.0 never came, so the old Moodle still flashed up while a page loaded. Now it does. If you would rather not have it, it can be turned off in the settings.
- The **Tovább** menu of a course was open all the time.
- An empty strip stayed on the right side of the page for those who had left Moodle's blocks open.
- On a profile, Moodle's button for resetting the page was under the bell.
- Small labels such as "Tanulók elől rejtve" in the list of assignments and "Jóváhagyás folyamatban" in a database were white in the dark themes.
- Many of Moodle's small pictures are black, and could not be seen in the dark themes: the arrows of drop-down lists, the icons of the text editor, the kinds of questions, files and activities in lists, and the arrows that fold the gradebook. The QR code on a profile was dark too, so a phone could not read it. Text that Moodle writes in blue, green or red is lighter there now.
- Light boxes had light text on them in the dark themes: the result of a rubric or a marking guide for the student who got it, short messages such as "Mentve", lists of suggestions, the box for dropping files, unread posts in a forum, the buttons for signing in with a Google or Microsoft account, and the text editor of older Moodles.
- On a phone some pages were wider than the screen: the content bank, forms with a search field in them, and the tables of permissions. Where Moodle has two lists beside each other, for putting people into a group or giving them a role, they now stand under each other.
- An enlarged picture that has no background of its own is on white.
- In a narrow window, such as on a tablet, the name of a course was squeezed under the buttons beside it. With the blocks open, its tabs ran into the buttons too.
- On sites with Moodle's Classic theme the pages use the whole width of the window, **Feladatok** is no longer squeezed between two columns of blocks, the top of an activity says its own name and not that of the course, and teachers get the **Szerkesztés** switch: the button for it was hidden.
- **Kurzusletöltő** listed the files of a section inside a section twice, and saved them twice.
- When you open one of Moodle's windows with the keyboard, the frame is around the window. It used to reach down to the bottom of the screen.
- The text editor in full-screen mode really fills the screen. BetterMoodle's menu covered its left side.
- The small calendar for picking a date has the colours of the theme. It was white in all of them.
- The menu of a row opens whole when its table has only that one row, such as a database with a single field. It was cut off at the edge of the table.
- Blocks on your own dashboard and profile can be added and moved again: the button for it looks like one, and the menus of the blocks are readable.
- An assignment that opens only after another one showed the state and the button of that other one on the course's page.
- **Printing** gives dark text on white paper, with the title of the page. In the dark themes it was pale grey, and the menu was on every sheet. More of a wide table fits, and **Feladatok** can be printed as well.
- Marking up a student's PDF works in every theme: a comment has the colour that you chose (it was always dark), and the menu of a comment, the saved comments and the search can be read.
- With less motion, some short messages of Moodle were gone before anybody could read them, such as "A vázlatos annotációk elmentve" while marking up a PDF.
- On a phone the table about your own hand-in was cut off on the right.
- "Munkamenet lejárt" also stood on the page for changing your password.
- The bar in the progress of a course was full at any value on some pages.
- Marks in Moodle's tables, such as the failed tasks, the newest attempt or what was changed between two versions of a wiki page, had light text on a light ground in the dark themes.
- More pages no longer reach over the edge of a phone: the templates and presets of a database, the window for a new question, who has not answered a feedback form, a user's activity report, and the lists of permissions and messages in the administration.
- When you changed **Kinézet** with a page of the gradebook or the participants open, the buttons at its top were gone until you loaded it again.
- After the browser's back button the **Szerkesztés** switch could show the opposite of what was on.
- With two Moodles open in two tabs, the courses and deadlines of one no longer turn up in the other, nor do they disappear because the other has none.
- If you use two Moodles, each has its own short names, covers, pinned and hidden courses. A course of the second one could get the name and the cover of another course that has the same number. What you have set up so far stays with the Moodle that you opened last. A full backup keeps them apart too.
- Where a school has a link to a course in its own menu, every activity had the cover and the name of that course, and its way back led there. In a course that is one activity only, the way back now leads to the dashboard: the course's own page opens the same activity again.
- If a Moodle does not hand out the list of your courses, a link in a post or in the calendar no longer gets into the menu as one of them.
- A grade written in words ("Megfelelt") is shown as it is. It used to be a dash.
- **Ctrl+K** and the permission for plugins no longer come up where plugins may not run, such as in a quiz's secure window or before signing in.
- What you can do nothing about is no longer called late: work on paper, an assignment or a quiz that is closed, and, with Moodle 5.1 or newer, work that has its grade although you handed nothing in.
- If you got more time for an assignment, the new deadline counts, on the dashboard, in **Feladatok**, in the popup and in the side panel. It used to be late under the old one. The calendar shows both days, as Moodle's own does. This needs Moodle 4.5 or newer.
- An online lesson that has begun is no longer overdue. This also goes for the Android app and the web app.
- BetterMoodle no longer takes note of the Google Drive videos in other websites. It kept the title and the links of every embedded Drive player until you closed the browser, though only those in Moodle are of use. They never left your computer.
- The setting **Videók és mappák kibontása helyben** now says that Moodle may count these activities as opened, because BetterMoodle reads them when you open the course.

### For students, and for everybody

What Moodle has in its own top bar and side panels is there again, and every kind of activity has BetterMoodle's look.

- **Üzenetek** is in the menu, with the number of unread ones. The messages page can be used on a phone.
- **Your name** at the bottom of the menu opens your profile, grades, calendar, files, settings and Moodle's language, and the links that your school put into Moodle's bar and footer.
- **Quizzes** show the list of questions while you write and when you look back. The clock, the marks and the feedback are readable in the dark themes.
- **Books** have their contents, **lessons** their menu and clock beside the page.
- **Késznek jelölés** is on the activity's page too.
- On a course's page an assignment says where you are with it: **Beadás**, **Szerkesztés**, **Piszkozat**, **Beadva**, your grade, or Moodle's own word on why there is nothing to hand in.
- New filters on a course's page: **Tesztek**, **Fórumok** and **Oldalak**, when the course has any.
- **Blokkok** is there for students too, if the page has blocks.
- The text editor, the file picker and Moodle's dialogs follow the theme. Dialogs no longer open under the menu, and the bar with the save button fits on a phone.
- Switches, the tabs inside a page on a phone, the arrows in a folder and the icon of unusual activities are visible in the dark themes. The names in a section stand in one line.
- Where Moodle lets you request a course, the link is in the menu under your name, on the page with your courses.
- An assignment that is locked says **zárolt** in **Feladatok**, and its preview says what opens it.
- A quiz that opens in Moodle's secure window has no menu on purpose. BetterMoodle no longer puts one there, nor links that lead out of the quiz.
- If somebody tried to sign in to your account with a wrong password, Moodle tells you once, in a place that BetterMoodle hides. The message is now at the top of the page. Schools can turn it off.

Fixed: something that had opened was listed as overdue on the dashboard, and choosing a filter hid the activities inside subsections. While Moodle is being maintained, its message is there in place of the dashboard.

### The first day, and looking around

- The pages for a new password, a forgotten one and a new account look like the page for signing in. If your school wants you to choose another password first, **Kijelentkezés** is there too: until now there was no way back.
- The policies that a school wants you to accept fit in their small window.
- If you are not signed in, or only as a guest, the menu has **Bejelentkezés**, the school's front page, its links and the languages. It used to have a dashboard, tasks and **Kijelentkezés**, which such a visitor has no use for.
- Where a school has Moodle's block for signing in on its front page, that page was a narrow column without a menu, and nobody could sign in there. It is an ordinary page now, and the block is behind **Blokkok**.
- "Munkamenet lejárt" stands above the form only when a session has expired. It was also there after a wrong password, after signing out, and for a visitor who pressed a link.
- Looking around as a guest no longer empties the list of courses and deadlines in that browser.
- Plugins never run on a page where the password of your account is typed. The quick search could start them on the page for changing it.
- What is wrong with a field in a form is written in a red that you can read in the dark themes, and the field has a red frame.
- In the Android app and the web app, a new account that must first choose a password, fill in something or accept a policy only got "Ezt nem sikerült betölteni" and a code. They now say what to do and open Moodle's website for it. The saved courses and tasks stay in the app meanwhile; Moodle sends an empty list then, which used to replace them.

### The web app, for iPhone, iPad and any other browser

**It has two layouts now, and does most of what the Android app does.** On a phone or an upright tablet it looks like the Android app, with five tabs at the bottom. In a wide window, on a computer or on a large tablet held sideways, it looks like the extension, with the menu on the left. This goes for the original look too.

- **Feladatok** has every assignment of every course in one list, with filters and a search. In a wide window the one that you pick is shown beside the list.
- **Naptár** shows a month with everything that has a date. A wide window can also show a week or a day, with your deadlines beside it.
- **Jegyek** has your grades in all courses, and each single grade of a course.
- **Written answers.** If an assignment asks for a text, you can write it in the app, and hand it in together with files by one button. What you write stays on your device until you hand it in, also when the page is closed.
- **Forums** can be read, and you can answer a post.
- **Formatted texts.** Descriptions, posts and Moodle's pages have their headings, lists, tables, pictures and links. A link to a course or an activity opens in the app.
- **Marking as done** works on a course's page, for the activities where Moodle lets you do it yourself.
- If you grade, the start page and **Feladatok** begin with what waits for your grades.
- **Without a connection** you see what the app knew last, also when you have closed it since, and from when that is. All of it is deleted when you sign out.
- Every page can be used with the keyboard alone.

A web page cannot do everything: it does not notify you while it is closed, it cannot save a Google Drive video whose owner turned downloading off, and it cannot sign in with a school's Microsoft or Google account. Quizzes and messages open on Moodle's website, which it cannot restyle either; that is what the extension is for.

Fixed: the start page called things late that you could do nothing about, such as work on paper, an assignment that is closed, or one that has its grade already. After you got more time for an assignment, it still showed the old deadline, and called it late once that day was over. A .json file could not be downloaded. With a bad connection right after an update, the app could start with files of two versions and stay empty. Under **Megjelenés → Kurzusaid egyenként** the word "null" stood below the picture of a course.

### The Android app and the web app

An assignment that you grade says how many works came in and how many wait for your grade. Both apps used to call it your own work that you had not handed in.

- **Leadott munkák** on its page opens the works on Moodle's website.
- In the Android app **Feladatok** starts with what waits for your grades, and only that counts as **Teendő**. The first ones are on **Kezdőlap** as well, those of courses that have ended last.
- Where the groups are separate, the numbers are those of your own groups.
- The numbers are Moodle's own if your school has Moodle 5.1 or newer. An older one does not tell the apps everything: works that a group handed in together never wait for a grade there, somebody in two groups counts twice, and whoever may only look at the works gets numbers too.
- Pulling the list down on **Kezdőlap** asks for the numbers again.
- Whoever looks after courses without being enrolled in them can open their assignments.

Fixed: some dates that Moodle sends are no deadlines. The day by which the teacher should finish grading was shown as the deadline of the assignment, a quiz that had opened was listed under **Lejárt**, and the phone announced the opening as a deadline. In the Android app **Feladatok** no longer opens with half of the list, which then moved about, and the app signs in once when Moodle has ended the session, also if you go to another page meanwhile. **Naptár** no longer repeats the date beside the time.

Fixed in the web app: adding a file could delete a photo that you had pasted into the text of your submission. The app only looked for words there, did not show the photo, and saved an empty text over it. Now it leaves such a submission as it is, says so and opens it on Moodle's website for you. A submission with folders in it is left alone too. If you have changed your submission on another device since you opened the page, nothing is saved before you have seen the new one. And if you edit a file after picking it, the app asks you to pick it again; it used to say that Moodle could not be reached.

The web app now asks Moodle again after five minutes. It showed the deadlines of the morning until you closed it, and an assignment that was new since then could not be opened. If you sign out in one tab, the other tabs sign out too.

Without a connection, or while Moodle is being maintained, the web app says that what you see was saved earlier, and asks again by itself when the connection is back. It used to show old deadlines without a word, and **Frissítés** threw them away. In the Android app **Feladatok** says it too when Moodle answers only some of its questions.

A section inside a section stands where the teacher put it. In both apps its name led nowhere, and its activities were at the very end of the course. A section that is still locked says what opens it; without a description it was missing from the course. The web app says it for locked activities as well.

The short names and covers that you gave to courses stay with their Moodle in both apps as well. If you signed in to another school's, its courses with the same numbers had them too.

### The Android app

**What you write arrives once, and the way you typed it.**

- The spaces at the beginning of a line stay. A program typed as an answer, in an assignment or in a forum, used to arrive without its indentation.
- If the connection breaks while you answer in a forum, the app looks whether your answer is there before it sends it again. It could be posted twice.
- Where handing in means agreeing to a statement, such as that it is your own work, you can read it before you do.
- An assignment with a time limit, or one that wants another kind of answer than files or text, is handed in on Moodle's website, and the app opens it for you. Until now it saved what it knew and said nothing about the rest.

**Forums** show their older topics too: **Régebbiek**, at the end of the list, gets the next 50. A private reply says that the others cannot see it.

Fixed: **Kezdőlap** called things late that you could do nothing about, such as work on paper, an assignment that is closed, or one that has its grade although you handed nothing in. After you got more time, the old deadline was still there as late, the reminders went by it, and the page of the assignment said that it takes nothing after that day. An activity that your teacher left off the course's page was listed all the same. In another time zone than the one in your Moodle profile, **Naptár** could show something under the wrong day. On an older Moodle the whole table of a rubric stood in place of the grade. The first start asks your school's Moodle much less: it went through all of your assignments only to find out whether you grade any.

### Firefox

BetterMoodle has now been run in a real Firefox (162): the pages of a student in both looks, the popup, the sidebar, the settings, the welcome page, the plugins and downloads. Three things were wrong there:

- The ZIP of a folder was called `download_folder.php`, and a file could be called `view.php`. Downloads have their real names now.
- A school whose Moodle has a plain `http` address could not be found on the welcome page.
- A course could have a wrong name and cover for a while, such as "Deutsch (de)", if you left a page before it had loaded.

The Firefox version is still unsigned, so Firefox forgets it when it is closed.

## 1.4.0

### What's new

**BetterMoodle speaks English and German too.** The extension, the web app, the Android app and the website, all in Hungarian, English and German.

- At first it follows the language of your browser or phone. If yours is another one, you get English.
- You can choose it yourself under **Nyelv (Language)**: in the extension's settings window, under **Megjelenés** in the web app, and under **Profil → Beállítások** or on the sign-in screen in the app.
- If you already use BetterMoodle, it stays Hungarian until you change it.
- What Moodle and your teachers write is not translated. Moodle has its own language setting; the extension links to it.

**Shorter names.** Courses, teachers and anything else with a long name can have a short one: "Matematika 11.B 2025/2026 (1. félév)" becomes "Matek". In the extension, the web app and the Android app.

- Press the pencil beside the title on a course's page, or open **Nevek** in the settings. There you find all your courses, and your teachers as Moodle lists them. Under **Bármi más** you can shorten any other text.
- The short name is shown everywhere: in the menu, on the books on the shelf, in the calendar, in **Feladatok**, in forums and in notifications. The search finds both names.
- Only you see it. In Moodle nothing changes, the picture on the cover stays, and downloaded files keep their names. Leave the field empty and the original is back.
- The names stay in that browser or on that phone. A shared look never has them in it. A full backup from the extension does, and the web app and the Android app read that too.

**A welcome page for new users.** It opens when the extension is installed. It asks for your language, the address of your school's Moodle, a theme and pictures for the covers, and then shows where everything is and what it does. You can open it again under **Nyelv (Language) → Bemutató**.

**Moodle's notifications, and you can delete them.** In the extension they had gone missing: BetterMoodle hid Moodle's own bell.

- Extension: a bell beside **Testreszabás**, with the number of unread ones. It is also in the menu, in the popup, in the side panel and in the quick search. Web app: a bell at the top. Android app: the bell on **Kezdőlap**, as before.
- You can delete one or all of them, and undo it. Moodle has no way for an app to delete a notification, so BetterMoodle marks it as read in Moodle and takes it off your list in that browser or on that phone. Moodle clears old ones away itself.

**Your phone tells you.** The Android app can send notifications, also while it is closed: before a deadline, about new and moved deadlines, results, new course material, messages, everything that Moodle shows behind its bell, and new versions of the app.

- It is off at first. The app offers it once on **Kezdőlap**; later you find it under **Profil → Beállítások → Értesítések**. Each kind has its own switch, and you choose how long before a deadline you hear about it.
- Tapping one opens the task, the course or the message. What you have handed in is not mentioned, and what you have seen in the app disappears from the phone's list.
- Your phone asks your school's Moodle about every 15 minutes, straight from the phone. Android decides the exact moment to save battery, so a notification can be late. There is no BetterMoodle server that would see them.

**BetterMoodle says when there is a new version.** The app and the extension ask GitHub once a day for the number of the latest one, and send nothing about you. You see it on the first page, with **Most nem** if you do not want it now. In the extension **Névjegy** leads you through the update and starts the new version with one button, so your settings stay. You can switch the question off.

**Found a problem? Report it with a button.** It opens a report on GitHub with the version, your browser or phone, the language and the theme already in it. Your name, your school's address and your courses are not. Without a GitHub account you can copy the same text or send it in a message.

- Extension: the **!** button at the bottom of the popup, or **Névjegy** in the settings. Web app: **Hibabejelentés** at the bottom of every page. Android app: under **Profil**. In the web app and the Android app it is on the sign-in page as well.
- Anyone can see a report on GitHub, so leave out names and cover them in pictures too.

**A new look: every course is a school textbook.** The same in the app, the extension, the web app and on the website.

- Every course has its own illustrated cover. The picture follows the subject: a set square for maths, a quill for literature, a router for networks. There are 54 subjects, among them frontend, backend, containers, databases, Python, Java, cybersecurity, robotics, cooking, law, fashion and farming. You see the same cover on **Kezdőlap**, in the calendar, in **Feladatok**, on the course's page and in the popup.
- In the app and the web app the courses stand on a shelf at the top of **Kezdőlap**, each with the number of its open deadlines.
- In the extension the covers are in the menu, each with the number of open tasks in that course (on Moodle 5.1 or newer; on older versions after you open **Feladatok**). If you also want them on a shelf above the calendar on **Irányítópult**, switch on **Könyvespolc** under **Elrendezés**.
- Deadlines are plain rows: what and which course on the left, the day and the time on the right. Overdue ones say how many days ago they were due.
- The colours are the ones BetterMoodle started with: black or white with blue buttons, black with green on **Fekete (OLED)**, and **Catppuccin**. The covers are what stands out.
- New typeface: Gabarito, bundled, so nothing is loaded from another server.
- The look BetterMoodle started with is still there: choose **Eredeti** under **Fejlesztői beállítások**. In the app that is under **Profil**, in the extension in **Testreszabás**, in the web app under **Megjelenés**.
- The timetable look of 1.3.0 is gone.

**New settings.** **Testreszabás** opens a window in the middle of the page, with chapters on the left and a search box. Nearly every part of BetterMoodle can be switched on or off there, changes show at once, and the eye button hides the window while you look at the page.

- **18 themes** instead of four, among them **Iskolai tábla**, **Tinta**, **Neon**, **Papír**, **Menta** and **Nagy kontraszt**. You can use one by day and another at night.
- **Make your own theme.** Pick five colours; BetterMoodle works out the rest and tells you if a text would be hard to read.
- **Other pictures on the covers:** besides the school subjects there are animals, space, and plain shapes. Each can be drawn in 11 styles, from comic to blackboard, blueprint, neon and pixels, in ten colour sets.
- A single course can have another picture, colour or name, or be hidden.
- **Two courses with the same picture?** BetterMoodle tells you above your deadlines, and **Lecserélem** lets you choose another one; pictures that are already on a course of yours are pale there. **Maradjon így** hides the message for good. It only comes back when another course gets that picture too.
- **Backgrounds:** squared or lined paper, dots, confetti, or your own picture.
- **15 icons** for the browser's toolbar and for the app on your phone. The one you choose is also on the browser tab of your Moodle, in place of the school's icon; you can switch that off under **Ikonok**.
- Font, size, spacing, corner rounding, larger contrast, your own shortcuts, and a backup in one file.

**Share how it looks.** A theme, a cover pack or your whole look becomes a code. Whoever pastes it into the extension, the web app or the Android app sees the same. You can also try the themes and covers on the website and copy the code from there.

**Plugins (Kiegészítők): things Moodle cannot do.** Fourteen come with the extension. All are off at first except **Gyorskereső**, which opens with Ctrl + K and takes you to any course, task or single setting.

- **Saját teendők**, **Heti óráim**, **Fókuszidő**, **Háttérzaj**, **Kurzusjegyzetek**, **Tanulókártyák**, **Átlagszámító**, **Visszaszámláló** and **Tanulási sorozat** for studying.
- **Határidő-emlékeztető** warns you before a deadline, **Naptárba küldés** takes your deadlines to your phone's calendar, **Kurzusletöltő** saves every file of a course into folders, and **Olvasómód** makes long pages easy to read, also aloud.
- Anyone can write a plugin and send it as a code. You see what it may look at before you switch it on, and it cannot reach anything else.
- What you write in a plugin stays in your browser, and plugins only run on your own Moodle: any other site has to be allowed first.

**No more stock picture on the sign-in page.** Since version 5.2 Moodle fills half of that page with a picture and its own user numbers. With BetterMoodle only the form is there, in the middle. If your school wrote something there itself, you find it under the form.

**The old Moodle no longer flashes up while a page loads.** You see a small animation with a loading bar instead; there are five to choose from. BetterMoodle also moves more: a new theme spreads from where you clicked, a finished item gets a stamp, and a paper plane flies off when you hand something in. If your computer is set to show fewer animations, BetterMoodle follows it; **Testreszabás → Mozgás → Mind** turns them on anyway.

**Easier on a phone and with the keyboard.**

- The menu on Moodle pages closes with its new X, with Esc, or with a tap beside it. The grades table can be scrolled sideways.
- On a narrow screen the deadlines come first on **Irányítópult**, before the calendar, and plugins with a panel are listed in the menu instead of covering the edge of the page.
- The tabs of a course say what they are, not only show an icon; on a phone the open one does. You can still choose icons only under **Elrendezés**.
- Course, assignment and grades pages show the whole book at the top, without the name on it, because the title stands beside it. Only the books on the shelf have their names on them.
- On a computer **Feladatok** opens with the task that is due next, so the preview is not empty. Moodle counts that task as viewed; if you do not want this, switch off **Előnézet a lista mellett** under **Tananyagok és feladatok**.
- On a phone the refresh button of **Feladatok** is an icon beside the filters.
- When a video cannot be downloaded, the window tells you what to do and has an **Újra** button. Before, some errors could only be closed.
- In the web app overdue tasks have their own group, **Lejárt**.
- Small buttons, links and calendar days are easier to hit. The search fields show clearly when you are typing in them.
- The red of overdue tasks is darker on the light theme, so it is easier to read.
- In light mode the website and the web app have a white logo instead of the black one.
- The website has a privacy page, a page for wrong addresses, and a picture and description when you send its link to somebody. Search engines and AI assistants find a list of its pages and a plain text version.
- The website has a menu on phones. Both the website and the web app have a link for the keyboard that jumps straight to the content.

**In the Android app,** all this is under **Profil → Beállítások**, except the plugins, the fonts and the backgrounds. You can also choose which page the app opens with, what **Kezdőlap** shows, and to download only on Wi-Fi. Here too the books arrive on the shelf when the app opens, and a new theme spreads from your finger.

**Fixed:** on a page with a video or a file, the popup and the side panel stayed half empty. The names there, and the names of saved videos, no longer end in an extra "Fájl". Covers in the pixel style no longer have thin lines across them. In the Android app a task's page now counts the days since the deadline the same way as the list.

**If you have 1.3.0 on your phone,** remove it before you install this version, then sign in again. Your downloaded files stay.

## 1.3.0

### What's new

**Feladatok: every assignment in one list, in the app and in the extension.** No more searching course by course. The new **Feladatok** page shows the assignments of all your courses: overdue, coming up, without a deadline, and everything you have already handed in or missed. Each one shows its course, deadline and whether you handed it in, and opens with one tap. In a wide browser window a click first shows a preview beside the list: the description, the files, your submission and the feedback; a second click opens the task. You can search it and show only what is left to do. In the app it is a tab at the bottom; in the browser it is in BetterMoodle's side menu, in the popup and in the side panel.

**Android app, rebuilt.** The app no longer shows the Moodle website with the extension on top. It is now a native app with its own screens, and it talks to your Moodle through the same mobile API as the official Moodle app.

- **Kezdőlap** shows the next two weeks at a glance, then your deadlines, overdue ones first. **Naptár** shows any month.
- **Kurzusok** has your courses with progress, course material, files, grades and manual completion.
- Assignments: status, time left, feedback, and handing in files, photos or text. Nothing changes on Moodle until you confirm, and if your submission changed elsewhere in the meantime, the app stops and shows you the new state first.
- Videos play in the app and continue where you left off. Forums, notifications (the bell on **Kezdőlap**), pages and folders have their own screens. Quizzes and other activities open on the Moodle website inside the app.
- What you have already opened can be read without internet, and downloaded files are listed under **Profil**.
- **Your sign-in is remembered.** The app keeps your school's address and your username, and, if you leave **Jelszó megjegyzése** on, your password, encrypted with a key that never leaves the phone. When Moodle ends the session, the app signs in again by itself. Signing out deletes the password.
- Schools that sign in with Microsoft, Google or another account can do so in the browser.

**Extension: Google Drive videos can be saved even when downloading is turned off.** **Letöltés** now saves the video your player shows, with sound, as one MP4, in the quality you pick. If the owner allows downloading, you still get the original file. This works for videos you can already watch; copy-protected videos are refused. Please respect your school's rules and the author's rights: keep the copies to yourself.

**A new look, the same in the app, the extension and on the website.** Everything is laid out like a school timetable.

- Every course has its own colour, and only courses have colour. A task is a solid block in its course's colour, with the time in large figures. What you have finished keeps only the outline.
- The calendar, the deadlines, **Feladatok**, course pages and the app use the same colour for the same course.
- Buttons and the selected menu item are black on the light theme and white on **Éjfél** and **Fekete (OLED)**. **Catppuccin** keeps its blue, and your own accent colour still applies if you set one.
- The deadlines beside the calendar show overdue tasks first, then what is due next, with the date and the time left.
- The popup now shows your next deadlines. Theme and size stay there; the settings you change less often moved to the settings page.
- New typeface: Archivo, bundled, so nothing is loaded from another server.
- Themes are now called **Éjfél**, **Fekete (OLED)**, **Catppuccin** and **Világos**. If you set the corner rounding yourself, your value stays.

**The web app for iPhone** has the same colours, typeface and course blocks.

**New website.** It shows the app and the extension with new pictures, and explains how to install each.

**Extension, smaller fixes.**

- Course names with an "&" are no longer shown as `&amp;` in the side menu and the calendar.
- The course's grades tab no longer gets the participants' icon.
- In the light theme, the **Teljes méret** button under an enlarged picture is readable.
- On phones, the buttons above a video fit in one row.
- Moodle's original view stays on when you open another page.
- Deadlines disappear from the lists once everything is handed in, and another student's courses no longer show after a change of account.
- The calendar shows both when two courses have a task with the same name on the same day.
- After a Drive video's link expires, the next download asks for a new one.

### Known issues

- **The extension's new look** was checked on a simulated Moodle, not on every page of a real one.
- **Feladatok lists assignments only**, not quizzes or other activities.
- **Feladatok in the browser** was tested on one school's Moodle (5.1 or later) and against a simulated 5.1 and 4.5; the preview only against a simulated one so far. Showing a preview counts as viewing the assignment in Moodle, also for the task that opens by itself. On older versions it reads Moodle's own list of each course, which Moodle counts as a visit to that course.
- **Android app testing so far:** one phone (Samsung Galaxy A52s, Android 14) against one school's Moodle. Handing in an assignment has only been tested against a simulated Moodle.
- **Drive download testing so far:** one real video with downloading turned off, saved in Brave at 720p with sound. Joining separate picture and sound has only been tested against a simulated Drive. The download may stop working when Google changes its player.
- **Updating the Android app still needs an uninstall**, which also deletes the remembered sign-in: each APK is signed with a different, temporary key.
- In the Android app, Drive videos shared only with school accounts do not play inside the app. **Megnyitás a Google Drive-ban** opens them where you are signed in.
- YouTube videos still need an outside tool.
- The Firefox build is untested and unsigned.

## 1.2.1

### What's new

- **Extension and Android app:** on phones, Google Drive videos in SuperVideo activities now get a square player, so Google's control bars (play, time, volume, settings, fullscreen) are no longer cut off. Desktop keeps the wide player.

### Known issues

- **Updating the Android app still needs an uninstall:** the APK is signed with a temporary key on each build. Uninstall the old app first and sign in again.
- The other 1.2.0 and 1.1.0 known issues below still apply.

### Coming next

Unchanged from 1.2.0: a permanent signing key for the Android app, a tested and signed Firefox version, and the planned web app additions.

## 1.2.0

### What's new

**Android app (new).** Each release now includes `BetterMoodle-android.apk`: a small Android app that opens your own Moodle site and runs the extension's full interface on it, the same code as in desktop Chrome. Download it from the website's Android row or from this release, open it, and allow the install when Android asks.

- On first launch it asks for your Moodle address (pasted page links are trimmed to the site root, HTTPS only). After that it opens your dashboard directly.
- You sign in on Moodle's own login page, as in a browser.
- Course videos and file downloads work through the extension, as in the browser. Files go to Android's Downloads.
- Uploading to an assignment opens Android's file picker.
- The back button first closes open overlays (file picker, sidebar, customizer) before leaving the page.

**Extension.** Moodle's file picker (*Állományválasztó*) is now readable in the dark themes: its repository list, toolbar, file views and confirmation panel follow the theme. On phones it sits above the BetterMoodle top bar. Phones also get a tidier top bar and a month calendar that no longer cuts event names short.

**Website.** The Android row now has a **Letöltés (.apk)** button.

### Known issues

- **Updating the Android app needs an uninstall.** The APK is signed with a temporary key on each build, so a newer APK cannot install over an older one. Uninstall the old app first; you will need to sign in again. A permanent signing key is planned.
- **Android app testing so far:** one phone (Samsung Galaxy A52s, Android 14) against one school's Moodle. The popup's media list and the side panel have no Android screen yet.
- The 1.1.0 known issues below still apply: the Firefox build is untested and unsigned, and the web app needs a Moodle password, among others.

### Coming next

These are planned, not promised:

- A permanent signing key for the Android app, so updates install without uninstalling.
- **Firefox:** testing in a real Firefox, then a signed version on addons.mozilla.org.
- **Web app:** a sign-in option for schools that only use single sign-on, more activity types inside the app, and an explicit, confirmed **submit for grading** button.

## 1.1.0

### What's new

**Web app (new).** BetterMoodle now also comes as an installable web app at <https://csps0.github.io/BetterMoodle/app/>, made for phones. It does not restyle Moodle pages: it talks to your own Moodle through the same mobile API the official Moodle app uses.

- Sign in with your Moodle address, username and password. Pasted page links are trimmed to the site root, and only HTTPS is accepted. Only the token is stored; **Kijelentkezés** deletes it.
- Dashboard with upcoming deadlines (overdue ones marked) and your courses, with progress and search.
- Course pages with sections and activities, and file and folder downloads.
- Assignments: status, due date, remaining time, description, attachments and feedback. Uploading takes two separate steps: files first go to a draft on the server, and only a confirmed **Mentés a beadásba…** changes your submission. The app checks the assignment's file count, size and type limits first, and never submits for grading on its own.
- Videos: SuperVideo activities play inside the app (Google Drive, YouTube, Vimeo and uploaded files), and so do video files in normal file activities. Drive videos have a **Letöltés** button. **Teljes képernyő** plays the video full screen in landscape.
- Install it from the website's **Telepítés** button: one tap in Chrome and Edge, step-by-step help on iPhone. The app starts offline (shell only) and has the same four themes as the extension, plus automatic light/dark.

**Firefox (experimental).** Each release now includes `BetterMoodle-firefox.zip`, built from the same sources. In Firefox it uses the sidebar instead of Chrome's side panel. Load it via `about:debugging` → *This Firefox* → *Load Temporary Add-on*.

**Website.** A new *Elérhető változatok* section lists Chrome/Edge, Firefox, the web app (**Telepítés** / **Megnyitás**) and the upcoming Android app. The dark palette is softer and matches the extension, and link previews have a new share image.

**Releases and CI.** A release now builds the Chrome and Firefox extensions and a ZIP of the web app, plus the Android app once it is in the repository. A new CI workflow checks every push. The website deploy also publishes the web app. All workflows run on Node.js 24.

### Known issues

- **Firefox build not yet tested in Firefox.** It is generated from the Chrome build and checked, but has not been run in a real Firefox. It is unsigned, so it only loads as a temporary add-on and disappears when Firefox restarts.
- **Web app sign-in needs a Moodle password.** Schools that only allow Microsoft, Google or other single sign-on cannot sign in to the web app. The school's Moodle must also allow the mobile app.
- **Google Drive videos** use Google's own player, whose controls the app cannot change; use **Teljes képernyő** on phones. Restricted Drive files only play when the browser is signed in to a Google account that can open them. Drive recordings are often `.mkv`, which phones cannot play outside Google's player.
- **Not yet tested on a real site:** YouTube, Vimeo and uploaded videos, and saving an assignment submission (tested against a test server only).
- **Web app limits:** quizzes, forums, pages and other activities open on the Moodle website, where you must sign in separately. Final submission for grading is done on the Moodle website. Assignments that also have an online-text answer with existing text must be edited on the website. Only the app shell works offline, not your course data.
- **Extension on phones:** the extension itself still works only in desktop Chrome and Edge. On phones, use the web app.

### Coming next

These are planned, not promised:

- The **Android app** (it runs the extension's full interface on your own Moodle site), attached to releases as an APK.
- **Firefox:** testing in a real Firefox, then a signed version on addons.mozilla.org for permanent installs.
- **Web app:** a sign-in option for schools that only use single sign-on (pasting a token from Moodle's *Security keys* page), more activity types inside the app, and an explicit, confirmed **submit for grading** button.

## 1.0.0

First release: the BetterMoodle extension for desktop Chrome and Edge. It gives any Moodle site a responsive layout, a cinema video view, a Shadow DOM customizer with four themes, one-click media downloads, and redesigned login and session pages.
