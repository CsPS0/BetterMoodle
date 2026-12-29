// The name of a downloaded file. Chrome takes it from what the server says; Firefox takes the end of the address,
// so the ZIP of a folder is called "download_folder.php" there.

globalThis.BetterMoodleDownloadName = (() => {
  const lastPart = (url) => { try { return decodeURIComponent(new URL(url).pathname.split('/').pop()); } catch { return ''; } };

  /** True when the address ends in the name of a file, and not in a page that sends one. */
  const isFile = (url) => /\.(?!(?:php|aspx?|jsp|cgi)$)[a-z0-9]{1,5}$/i.test(lastPart(url));

  /** Servers send the letters of a name as bytes, which fetch() hands over one by one. */
  function letters(text) {
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(text, (c) => { if (c > '\u00ff') throw new Error('not bytes'); return c.charCodeAt(0); }));
    } catch { return text; }
  }

  function said(disposition) {
    const coded = /filename\*\s*=\s*utf-8'[^']*'([^;]+)/i.exec(disposition)?.[1];
    if (coded) { try { return decodeURIComponent(coded.trim()); } catch { /* the plain name, then */ } }
    const [, quoted, bare] = /filename\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^;]+))/i.exec(disposition) || [];
    return letters(quoted?.replace(/\\(.)/g, '$1') ?? bare?.trim() ?? '');
  }

  /**
   * A name that every system takes, or '' when neither the server nor the address has one.
   * @param {string} url the address after all redirects
   * @param {string} disposition the Content-Disposition header
   */
  function of(url, disposition = '') {
    const name = (said(disposition || '') || (isFile(url) ? lastPart(url) : '')).replace(/[\\/:*?"<>|\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').replace(/^[. ]+|[. ]+$/g, '');
    const [, stem, type] = /^(.*?)(\.[^. ]{1,10})?$/.exec(name);
    return stem.slice(0, 120).trimEnd() + (type || '');
  }

  return { isFile, of };
})();
