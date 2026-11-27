// Vercel serverless: /api  -> Apps Script Web App
// Biến môi trường (Vercel > Settings > Environment Variables): GAS_URL, GAS_TOKEN, APP_PIN
const ALLOWED = ['list', 'upsert', 'remove', 'getConfig', 'saveConfig', 'getRanks', 'getBus'];

module.exports = async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const { GAS_URL, GAS_TOKEN, APP_PIN } = process.env;
  if (req.method !== 'POST') return res.status(405).send(JSON.stringify({ ok: false, error: 'Chỉ nhận POST' }));
  if (!GAS_URL || !GAS_TOKEN || !APP_PIN) return res.status(500).send(JSON.stringify({ ok: false, error: 'Thiếu biến môi trường' }));
  if (req.headers['x-pin'] !== APP_PIN) return res.status(401).send(JSON.stringify({ ok: false, error: 'Sai mã PIN' }));

  const body = req.body || {};
  if (!ALLOWED.includes(body.action)) return res.status(400).send(JSON.stringify({ ok: false, error: 'Action không hợp lệ' }));

  try {
    const r = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...body, token: GAS_TOKEN }),
      redirect: 'follow',
    });
    res.status(200).send(await r.text());
  } catch (e) {
    res.status(502).send(JSON.stringify({ ok: false, error: 'Không gọi được Apps Script' }));
  }
};
