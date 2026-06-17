const normalizePinwellApiUrl = (rawUrl) => {
  let url = String(rawUrl || '').trim();
  if (!url) return '';

  // Production .env often uses http:// for the public host — force HTTPS.
  if (/^http:\/\/internship\.aicte-india\.org/i.test(url)) {
    url = url.replace(/^http:/i, 'https:');
  }

  return url;
};

const buildPinwellCandidateUrls = ({
  internalEnvKey,
  publicEnvKey,
  defaultPublicUrl,
  loopbackPath,
}) => {
  const urls = [
    process.env[internalEnvKey],
    process.env[publicEnvKey],
    loopbackPath ? `http://127.0.0.1${loopbackPath}` : null,
    loopbackPath ? `http://localhost${loopbackPath}` : null,
    defaultPublicUrl,
  ]
    .map(normalizePinwellApiUrl)
    .filter(Boolean);

  return [...new Set(urls)];
};

module.exports = {
  normalizePinwellApiUrl,
  buildPinwellCandidateUrls,
};
