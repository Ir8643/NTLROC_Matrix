// Endpoint labels in the VRS sheets look like "Provider (Product / OS / Browser)",
// with "None" for parts that do not apply and uneven spacing around the slashes.
const LABEL = /^\s*([^()]+?)\s*\(([^()]*)\)\s*$/;

function part(value) {
  const cleaned = value.replace(/\s+/g, ' ').trim();
  return cleaned === '' || cleaned.toLowerCase() === 'none' ? null : cleaned;
}

function parseEndpointLabel(label) {
  const match = LABEL.exec(label || '');
  if (!match) throw new Error(`Unrecognised endpoint label: "${label}"`);
  const pieces = match[2].split('/');
  if (pieces.length !== 3) throw new Error(`Unrecognised endpoint label: "${label}"`);
  const [product, os, browser] = pieces.map(part);
  return { provider: match[1].replace(/\s+/g, ' ').trim(), product, os, browser };
}

function formatEndpointLabel({ provider, product, os, browser }) {
  return `${provider} (${product || 'None'} / ${os || 'None'} / ${browser || 'None'})`;
}

module.exports = { parseEndpointLabel, formatEndpointLabel };
