/*const ALLOWED = ['list', 'upsert', 'remove', 'getConfig', 'saveConfig', 'getRanks', 'getBus'];
*/
const ALLOWED = ['list', 'upsert', 'remove', 'getConfig', 'saveConfig', 'getRanks', 'getBus', 'getShifts'];
module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-pin');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Chỉ nhận POST' });
  }

  const { GAS_URL, GAS_TOKEN, APP_PIN } = process.env;

  if (!GAS_URL || !GAS_TOKEN || !APP_PIN) {
    return res.status(500).json({ ok: false, error: 'Thiếu biến môi trường' });
  }

  const pin = req.headers['x-pin'];
  if (!pin || pin !== APP_PIN) {
    return res.status(401).json({ ok: false, error: 'Sai mã PIN' });
  }

  const body = req.body || {};
  if (!body.action || !ALLOWED.includes(body.action)) {
    return res.status(400).json({ ok: false, error: 'Action không hợp lệ' });
  }

  try {
    const r = await fetch(GAS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...body, token: GAS_TOKEN }),
      redirect: 'follow'
    });

    const text = await r.text();
    res.status(200).send(text);
  } catch (e) {
    console.error('GAS call failed:', e);
    res.status(502).json({ ok: false, error: 'Không gọi được Apps Script' });
  }
};