function importMultipleGoogleAlerts() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();

  const feeds = [
    ['Presidente Epitácio', 'https://www.google.com.br/alerts/feeds/01321531609801707001/2913618100661186675'],
    ['Nova Andradina', 'https://www.google.com.br/alerts/feeds/01321531609801707001/3646331578638252316']
  ];

  const headers = ['Cidade', 'ID', 'Título', 'Link', 'Fonte', 'Publicado', 'Atualizado', 'Conteúdo', 'OG Title', 'OG Image'];
  const existingHeaders = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  if (existingHeaders.join() !== headers.join()) {
    sheet.clearContents();
    sheet.appendRow(headers);
  }

  const lastRow = sheet.getLastRow();
  const existingIds = lastRow > 1
    ? sheet.getRange(2, 2, lastRow - 1, 1).getValues().flat()
    : [];

  function extractDomain(link) {
    try {
      const urlMatch = link.match(/url=([^&]+)/);
      if (urlMatch && urlMatch[1]) {
        const decoded = decodeURIComponent(urlMatch[1]);
        const domainMatch = decoded.match(/^https?:\/\/([^\/]+)/);
        return domainMatch ? domainMatch[1].replace(/^www\./, '') : '';
      }
    } catch (e) {
      return '';
    }
    return '';
  }

  function extractRealUrl(link) {
    const match = link.match(/url=([^&]+)/);
    return match ? decodeURIComponent(match[1]) : '';
  }

  function fetchOpenGraphTags(url) {
    try {
      const html = UrlFetchApp.fetch(url, {
        muteHttpExceptions: true,
        followRedirects: true,
        headers: { 'User-Agent': 'Mozilla/5.0' }
      }).getContentText();

      const ogTitleMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
      const ogImageMatch = html.match(/<meta\s+property=["']og:image["']\s+content=["']([^"']+)["']/i);

      return {
        ogTitle: ogTitleMatch ? ogTitleMatch[1] : '',
        ogImage: ogImageMatch ? ogImageMatch[1] : ''
      };
    } catch (e) {
      return { ogTitle: '', ogImage: '' };
    }
  }

  feeds.forEach(([cidade, rssUrl]) => {
    try {
      const response = UrlFetchApp.fetch(rssUrl);
      const xml = response.getContentText();
      const document = XmlService.parse(xml);
      const root = document.getRootElement();
      const atomNS = XmlService.getNamespace("http://www.w3.org/2005/Atom");
      const entries = root.getChildren("entry", atomNS);

      entries.forEach(entry => {
        const id = entry.getChildText("id", atomNS);
        if (existingIds.includes(id)) return;

        const title = entry.getChildText("title", atomNS);
        const linkElement = entry.getChild("link", atomNS);
        const link = linkElement ? linkElement.getAttribute("href").getValue() : '';
        const realUrl = extractRealUrl(link);
        const source = extractDomain(link);
        const published = entry.getChildText("published", atomNS);
        const updated = entry.getChildText("updated", atomNS);
        const content = entry.getChildText("content", atomNS);
        const plainText = content.replace(/<[^>]+>/g, '');

        const { ogTitle, ogImage } = fetchOpenGraphTags(realUrl);

        sheet.appendRow([cidade, id, title, link, source, published, updated, plainText, ogTitle, ogImage]);
      });

    } catch (error) {
      Logger.log(`Erro ao processar XML de ${cidade}: ${error.message}`);
    }
  });

  const totalRows = sheet.getLastRow();
  const maxRows = 101;
  if (totalRows > maxRows) {
    const rowsToDelete = totalRows - maxRows;
    sheet.deleteRows(2, rowsToDelete);
  }
}
