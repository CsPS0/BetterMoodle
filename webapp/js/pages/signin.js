// BetterMoodle web app: signing in.
'use strict';

{
  const { h, icon, rest, isResting } = BMUi;
  const { tr } = BetterMoodleI18n;
  const LAST_SITE_KEY = 'bm.lastSite';
  let form = null; // stays while the page around it is drawn again, so that nothing typed is lost

  function build(self) {
    const last = BMApp.store.get(LAST_SITE_KEY) || '';
    const field = (id, more) => h('input', { id, name: id, required: true, ...more });
    const site = field('site', { type: 'text', inputmode: 'url', autocomplete: 'url', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://moodle.iskola.hu', value: last });
    const user = field('username', { type: 'text', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false' });
    const password = field('password', { type: 'password', autocomplete: 'current-password' });
    const button = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, tr('Bejelentkezés'));
    const wrong = h('p', { class: 'form-error', role: 'alert', hidden: !self.message }, self.message);
    const say = (text) => { wrong.textContent = text; wrong.hidden = !text; };

    async function submit(event) {
      event.preventDefault();
      if (isResting(button)) return;
      say('');
      const address = BMSite.normaliseSite(site.value);
      if (!address) {
        say(tr('Érvénytelen cím. Írd be a teljes HTTPS-címet, például https://moodle.iskola.hu'));
        return site.focus();
      }
      site.value = address;
      rest(button, true);
      button.textContent = tr('Bejelentkezés…');
      try {
        const token = await BMApi.login(address, user.value.trim(), password.value);
        BMApp.store.set(LAST_SITE_KEY, address);
        await BMApp.signIn(address, token);
      } catch (err) {
        say(err.errorcode === 'http404' || err.errorcode === 'invalidresponse' ? tr('Ezen a címen nem található Moodle, vagy nem érhető el a mobilos bejelentkezés. Ellenőrizd a címet.')
          : err instanceof BMApi.MoodleError ? err.message : tr('A bejelentkezés nem sikerült.'));
      }
      rest(button, false);
      button.textContent = tr('Bejelentkezés');
    }
    setTimeout(() => (last ? user : site).focus());
    return h('form', { class: 'card form', onsubmit: submit, novalidate: true },
      h('label', { for: 'site' }, tr('Moodle címe')), site, h('label', { for: 'username' }, tr('Felhasználónév')), user, h('label', { for: 'password' }, tr('Jelszó')), password, wrong, button);
  }

  /** A few closed schoolbooks stand on the card with the form. */
  const shelf = () => h('div', { class: 'login-shelf', 'aria-hidden': 'true' }, ['matek', 'magyar', 'nyelv', 'biologia'].map((subject, i) => {
    const inks = BetterMoodleCovers.inksOf();
    return h('span', { class: 'cover' }, BetterMoodleCovers.picture(subject, inks[(i + 1) % inks.length]));
  }));

  BMApp.page('signin', {
    message: '', // why the user was signed out
    title: () => tr('Bejelentkezés'),
    forget() { form = null; },
    draw() {
      form ??= build(this);
      const link = (text, act) => h('button', { class: 'link', type: 'button', onclick: act }, text);
      return {
        title: tr('Bejelentkezés'),
        body: [
          h('section', { class: 'login' }, h('img', { class: 'login-logo', src: BMLook.logo(), alt: '', width: 56, height: 56 }), h('h1', null, 'BetterMoodle'),
            h('p', { class: 'muted' }, tr('Jelentkezz be a saját iskolád Moodle-oldalára.')), BMApp.original ? null : shelf()),
          form,
          h('p', { class: 'fine login-note' },
            tr('A jelszavad csak a Moodle-oldalhoz kerül, az alkalmazás nem jegyzi meg. Ezen az eszközön a kapott belépési kulcs és az utoljára látott adatok maradnak, amíg ki nem jelentkezel. '),
            tr('Ha az iskolád csak külső (például Microsoft vagy Google) bejelentkezést használ, ez a mód nem működik.')),
          h('div', { class: 'login-links' }, link(tr('Megjelenés'), BMDialogs.look), BMDialogs.installed() ? null : link(tr('Telepítés'), BMDialogs.install), link(tr('Hibabejelentés'), BMDialogs.report))
        ]
      };
    }
  });
}
