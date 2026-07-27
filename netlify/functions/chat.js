// Netlify Function: puente hacia la API de NVIDIA (NIM).
// El navegador nunca llama directo a NVIDIA (evita bloqueos de CORS);
// en su lugar llama a esta función, que reenvía la petición con la
// clave que el usuario guardó en Ajustes.

const NVIDIA_ENDPOINT = 'https://integrate.api.nvidia.com/v1/chat/completions';

exports.handler = async (event) => {
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers, body: JSON.stringify({ error: 'Método no permitido.' }) };
  }

  let payload;
  try {
    payload = JSON.parse(event.body || '{}');
  } catch (_) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Cuerpo de la petición inválido.' }) };
  }

  const { apiKey, model, messages } = payload;

  if (!apiKey) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'Falta la clave de API de NVIDIA. Configúrala en Ajustes.' }) };
  }
  if (!Array.isArray(messages) || messages.length === 0) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: 'No hay mensajes que enviar.' }) };
  }

  try {
    const upstream = await fetch(NVIDIA_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: model || 'meta/llama-3.3-70b-instruct',
        messages,
        temperature: 0.6,
        top_p: 0.9,
        max_tokens: 1024,
        stream: false,
      }),
    });

    const data = await upstream.json().catch(() => ({}));

    if (!upstream.ok) {
      const message = (data && data.error && (data.error.message || data.error)) || `NVIDIA respondió con estado ${upstream.status}.`;
      return { statusCode: upstream.status, headers, body: JSON.stringify({ error: message }) };
    }

    const content = data?.choices?.[0]?.message?.content || '';
    return { statusCode: 200, headers, body: JSON.stringify({ content }) };
  } catch (err) {
    return { statusCode: 502, headers, body: JSON.stringify({ error: 'No se pudo contactar a NVIDIA: ' + err.message }) };
  }
};
