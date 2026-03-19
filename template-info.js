import dotenv from "dotenv";

dotenv.config();

const templateName = process.argv[2];
if (!templateName) {
  console.error("Uso: node template-info.js <template_name>");
  process.exit(1);
}

const accessToken = process.env.WHATSAPP_ACCESS_TOKEN || process.env.WHATSAPP_API_TOKEN;
if (!accessToken) {
  console.error("Env obrigatorio: WHATSAPP_ACCESS_TOKEN ou WHATSAPP_API_TOKEN");
  process.exit(1);
}

const wabaId = process.env.WHATSAPP_WABA_ID || process.env.WHATSAPP_BUSINESS_ACCOUNT_ID;
if (!wabaId) {
  console.error("Env obrigatorio: WHATSAPP_WABA_ID ou WHATSAPP_BUSINESS_ACCOUNT_ID");
  process.exit(1);
}

const graphApiVersion = process.env.WHATSAPP_GRAPH_API_VERSION || "v19.0";
const url = `https://graph.facebook.com/${graphApiVersion}/${wabaId}/message_templates?name=${encodeURIComponent(templateName)}&limit=50`;

const res = await fetch(url, {
  headers: {
    Authorization: `Bearer ${accessToken}`
  }
});

const text = await res.text();
if (!res.ok) {
  console.error(text);
  process.exit(1);
}

console.log(text);
