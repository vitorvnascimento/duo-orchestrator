// Redação de segredos antes de qualquer persistência (logs, artefatos, telemetria).
const ASSIGNED_NAME = "(?:(?:api|access|secret|private)[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|secret|password|authorization)";
const SECRET_NAME = `(?:${ASSIGNED_NAME}|token)`;
const QUERY_NAME = "(?:otp|passwd|pwd|passphrase|pin|sig|signature)"; // só como parâmetro de URL
const QUOTED_NAME = `(?:${SECRET_NAME}|(?<=[?&#])${QUERY_NAME})`;
/** Contagem de uso no singular (input_token: 120) não é credencial; no plural, nem casa com `token`. */
const USAGE_COUNT = "(?<![\\w-])(?:[rR]easoning[_-]?|[cC]ached?[_-]?|[rR]ead[_-]?|[wW]rite[_-]?|[cC]reation[_-]?)*(?:[iI]nput|[oO]utput|total|prompt|completion|reasoning|cached|max)(?:[_-]t|T)oken"; // INPUT_TOKEN=… é variável de ambiente
// Cabeçalho de vários parâmetros entre aspas: até a aspa que o abriu ('Authorization: Digest …' ou Authorization="Digest …").
// Aspa depois de "=", colada em texto ou seguida de outro parâmetro é interna: na dúvida, continua redigindo.
const quotedHeader = (q: string): RegExp => new RegExp(
  String.raw`((?:(?<=${q}(?:proxy-)?)authorization\s*:\s*|authorization["']?\s*[:=]\s*${q})(?:Digest|Hawk|OAuth|AWS4-HMAC-SHA256)\s+)(?!<redacted>)`
  + String.raw`[^${q}\\\r\n]*(?:(?:\\.|(?<==)${q}|${q}(?=[\w"'\\]|[ \t]*(?:,[ \t]*)?[\w-]+=))[^${q}\\\r\n]*)*`, "gi");
const PATTERNS: RegExp[] = [
  /\bAIza[0-9A-Za-z_-]{35}(?![0-9A-Za-z_-])/g,
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}\b/g,
  /\bnpm_[A-Za-z0-9]{36}\b/g,
  /\bsk-ant-[A-Za-z0-9_-]{8,}/g,
  /\bsk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{16,}/g,
  /\b(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{16,}/g,
  /\bxox[abpors]-[A-Za-z0-9-]{10,}/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/gi,
  /(authorization[\\"'`\s:=,]+(?:Basic|Token|Api-?Key|Negotiate|NTLM)\s+)[^\s"'`,}\\]+(?:\\\/[^\s"'`,}\\]*)*/gi,
  quotedHeader("'"),
  quotedHeader('"'),
  // Valor entre aspas sai inteiro (senha com espaço, vírgula ou aspas escapadas), no JSON e no JSON dentro de uma string.
  // Laço por trecho, não por caractere: um valor de vários MB estouraria a pilha do motor de regex.
  new RegExp(String.raw`(${QUOTED_NAME}"?\s*[:=]\s*")(?!")[^"\\\n]*(?:\\.[^"\\\n]*)*(?=")`, "gi"),
  new RegExp(String.raw`(${QUOTED_NAME}'?\s*[:=]\s*')(?!')[^'\\\n]*(?:\\.[^'\\\n]*)*(?=')`, "gi"),
  // No shell a barra não escapa a aspa simples: em 'senha\' o valor termina ali.
  new RegExp(String.raw`(${SECRET_NAME}\s*=\s*')(?!'|<redacted>')[^'\n]+`, "gi"),
  new RegExp(String.raw`(${SECRET_NAME}(?:\\")?\s*[:=]\s*\\")(?!\\")[^"\\\n]*(?:\\\\(?:\\\\|\\"|[^"\\])[^"\\\n]*)*(?=\\")`, "gi"),
  // Depois dos valores entre aspas, que já saíram inteiros: cabeçalho sem aspa que o feche vai até o fim da linha ou uma contagem de uso ou URL (`| input_tokens=`) fora de aspas.
  new RegExp(String.raw`(authorization[\\"'\x60\s:=,]+(?:Digest|Hawk|OAuth|AWS4-HMAC-SHA256)\s+)(?!<redacted>)[^\r\n|"]*(?:(?:"[^"\r\n]*"?|\|(?![ \t]+(?:${USAGE_COUNT}s?|\w{0,40}url)[ \t]*[=:]))[^\r\n|"]*)*`, "gi"),
  // `\/` é a barra escapada do JSON; `<redacted>&` já foi tratado como query de URL, e o resto dela fica.
  new RegExp(String.raw`("?${ASSIGNED_NAME}"?\s*[:=]\s*"?)(?!<redacted>[&#>])(?=(?:[^"\s,}\\]|\\/){6})[^"\s,}\\]*(?:\\/[^"\s,}\\]*)*`, "gi"),
];

// Senha em URL: usuário:senha@host. Sem "/", "?" e "#", para não confundir porta e caminho (host:3000/@escopo) com senha.
// Apóstrofo faz parte da URL, menos quando é ele que a abre ('postgres://…'); aí só o escapado (\') conta. No shell, `\$` é parte da senha.
// Site com porta seguido de um campo de e-mail (https://a.test:8443|email=ana@b.test) não tem senha. Nem antes de outro
// segredo (…:8443|token=…), que tem regra própria. Sem o nome do campo, esconde.
const PORT = String.raw`(?<!https?(?=:\/\/[\w-]+(?:\.[\w-]+)*:\d{1,5}(?:\|e-?mail[=:][\w.+-]{1,64}@[\w.-]{1,255}(?:[\s,;|]|$)|[|,;][\w.-]{0,64}${SECRET_NAME}["']?\s*[=:])))`;
const URL_PASSWORD = [
  new RegExp(String.raw`(${PORT}(?<!'[\w+.-]{1,20}):\\?\/\\?\/[^\s:/?#"\\]*:)[^\s/?#"\\]*(?:\\+[^\s\w/"\\][^\s/?#"\\]*)*(?=@)`, "g"),
  new RegExp(String.raw`(${PORT}(?<='[\w+.-]{1,20}):\\?\/\\?\/[^\s:/?#"'\\]*(?:\\'[^\s:/?#"'\\]*)*:)[^\s/?#"'\\]*(?:\\+[^\s\w/"\\][^\s/?#"'\\]*)*(?=@)`, "g"),
];
const URL_TEXT = [
  /(?<!'[\w+.-]{1,20}):\\?\/\\?\/[^\s"`\\]*(?:\\\/[^\s"`\\]*)*/g,
  /(?<='[\w+.-]{1,20}):\\?\/\\?\/[^\s"'`\\]*(?:\\\/[^\s"'`\\]*)*/g,
  /(?<![\w.%~/-])\/[\w.%~/-]*\?[^\s"'`\\]*/g, // relativa: GET /cb?token=…
];
const QUERY = new RegExp(String.raw`((?<!&)[?&#](?:[\w.%[\]-]*${SECRET_NAME}|${QUERY_NAME})=)(?!["'\x60])(<redacted>(?=[&#>]|$)|[^&#]*[^&#>])`, "gi");
/** Depois de um segredo na URL, só fica parâmetro claramente inofensivo: palavra curta, número de até 3 dígitos ou contagem de uso. */
const LATER_PARAM = /([?&#]([\w.%[\]-]+)=)(?!["'`])(<redacted>(?=[&#>]|$)|[^&#]*[^&#>])/g;
const redactQuery = (url: string): string => {
  const safe = url.replace(QUERY, (match, prefix: string, value: string, at: number, whole: string) => (REFERENCE.test(value) || isCount(prefix, value, at, whole) ? match : `${prefix}<redacted>`));
  const end = safe.indexOf("=<redacted>") + "=<redacted>".length;
  if (safe === url && end < "=<redacted>".length) return url;
  return safe.slice(0, end) + safe.slice(end).replace(LATER_PARAM, (match, prefix: string, name: string, value: string) =>
    /^(?:[a-z]{1,12}|\d{1,3})$/i.test(value) || (/tokens$/i.test(name) && /^\d+$/.test(value)) || REFERENCE.test(value) || value === "<redacted>" ? match : `${prefix}<redacted>`);
};
const BASIC = /(\bBasic\s+)([A-Za-z0-9+/_-]*(?:\\\/[A-Za-z0-9+/_-]*)*={0,2})/gi;

// Valor colado em `token=`. "&", ";", "," e "|" só terminam quando vem outro parâmetro; apóstrofo, quando não vem letra depois.
const PARAM = String.raw`[\w.%[\]-]{1,64}=(?![=\s"']|$)`;
/** Campo seguinte de um log: `nome=valor`, contagem de uso ou URL. `nome:` qualquer pode ser parte do segredo. */
const FIELD = String.raw`(?:${PARAM}|${USAGE_COUNT}s?[=:]["']?\d+["']?(?:[\s,;|&)\]}]|$)|\w{0,40}url:https?:)`;
const PLAIN = String.raw`[^"'\x60\s,;&|\\]*`;
const JOINED_VALUE = String.raw`(${PLAIN}(?:(?:\\/|'(?=\w)|;(?!\s|$|${PARAM})|,(?!\s|$|${FIELD})|&(?!${PARAM})|\|(?!${FIELD}))${PLAIN})*)`;
/** Variável de ambiente (DEPLOY_TOKEN=…): nunca é código. */
const TOKEN_ENV = new RegExp(String.raw`(TOKEN=(?!=|<redacted>[&#>])["'\x60]?)${JOINED_VALUE}`, "g");
/** Argumento de formulário do curl e cookie: também nunca é código (token=T3mp(2026)). */
const TOKEN_FORM = new RegExp(String.raw`((?:(?<!\S)(?:-[dF][ =]?|--(?:data|form)[\w-]{0,20}[ =])["']?[\w.-]{0,64}token=|token=(?<=(?:(?<!&)&[\w.-]{0,64}|cookie:[^\n]{0,500})token=))(?![=>]|<redacted>))${JOINED_VALUE}`, "gi");
const ARG = String.raw`(?:[A-Za-z_$][\w$.()[\]]*|\d+)`; // nome, chamada ou número: "9x-Yz" não é argumento
/** Só chamada ou índice completo (token=ler(x); token=tokens[i];) conta como código; o resto é tratado como segredo. */
const CODE = String.raw`[A-Za-z_$][\w$.]*(?:\(["'\x60]|(?:\((?:${ARG}(?:(?:,\s?|\s[+-]\s)${ARG})*)?\)|\[(?:(?:\+\+|--)?[A-Za-z_$][\w$.]*(?:[+-]\d+)?|\d+)\])(?=[;,)\]}.\s"'\x60]|$))`;
const TOKEN_JOINED = new RegExp(String.raw`(token["']?(?:=(?![=>]|<redacted>[&#>]|${CODE})["'\x60]?|\s*[:=]\s*["'\x60]))${JOINED_VALUE}`, "gi");
const LOOSE_VALUE = String.raw`(?![A-Za-z_$][\w$.]*(?:\([^\n]{0,200}\)|\([ \t]*$|\[[^\s\]]{0,200}\]))([^"'\x60\s,;&|<>(){}[\]\\]+(?:(?:\\\/|'(?=\w))[^"'\x60\s,;&|<>(){}[\]\\]*)*(?:[([][^\s"'\x60]*)?)`;
const TOKEN_LOOSE = new RegExp(String.raw`(token["']?\s*[:=](?![=>])\s*)${LOOSE_VALUE}`, "gim");
/** Só com espaço (sessionToken: valor). Sai antes de tudo: o campo colado anterior poderia engolir o nome e deixar o valor. */
const TOKEN_SPACED = new RegExp(String.raw`(token["']?(?:\s*[:=](?![=>])\s+|\s+[:=](?![=>])))${LOOSE_VALUE}`, "gim");
const COUNT_KEY = new RegExp(`${USAGE_COUNT}$`);
const COUNT_PREFIX = new RegExp(String.raw`${USAGE_COUNT}\\*["']?\s*[:=]\s*\\*["']?$`);
/** Decide pela chave e pelo valor dela: um segredo seguido de `input_token=1` continua segredo. */
const isCount = (prefix: string, value: string, offset: number, whole: string): boolean =>
  /^\d+(?:\/\d+)?[)\]};.,]*$/.test(value) && COUNT_PREFIX.test(whole.slice(Math.max(0, offset - 40), offset) + prefix);
/** Antes de `token=`: query, aspas, argumento de formulário do curl ou cookie. É atribuição explícita, não código. */
const EXPLICIT = /(?:[?&"'`]|(?:^|\s)(?:-d|-F|--data[\w-]*|--form[\w-]*)[ =]?|(?:export|env|set)\s+|cookie:[^\n]*)[\w.-]*$/i;
/** Referência inteira a uma variável ou comando ($TOKEN, ${TOKEN}, {token}, $(cmd), ${{ secrets.X }}): não é o segredo. */
const REFERENCE = /^(?:\$\{\{$|\$[A-Za-z_]\w*|\$?\{+[A-Za-z_][\w.]*\}+|\$\([a-z][a-z-]*\)?)[)\]/>;]*$/;

const looseToken = (match: string, prefix: string, value: string, offset: number, whole: string): string =>
  !REFERENCE.test(value) && !isCount(prefix, value, offset, whole) && value.length >= 6 && (/\d/.test(value) || /[\w+/~\\-]{24,}/.test(value)) ? `${prefix}<redacted>` : match;

/**
 * `token` sem aspas é comum em código, e o request.json redigido é relido na retomada. Colado (`token=valor`: env, query,
 * formulário) sai tudo. shortcut: com espaço ou dois-pontos (`token: valor`), só valor com dígito ou com 24+ caracteres seguidos sem ponto.
 */
function redactTokens(text: string): string {
  const joined = (match: string, prefix: string, value: string, offset: number, whole: string): string => {
    // Variável de ambiente e parâmetro de query ou formulário são atribuições explícitas: sai até valor curto.
    const next = whole[offset + match.length] ?? "";
    const explicit = /^(?:TOKEN=|-)/.test(prefix) || next === "&" || EXPLICIT.test(whole.slice(Math.max(0, offset - 200), offset));
    // Palavra curta seguida de `;`, `,` ou `)` é nome de variável em código; literal também não é segredo.
    const code = !explicit && ((value.length < 6 && /^[a-z]+$/i.test(value) && /[;,)]/.test(next)) || /^(?:null|true|false|undefined|None)[;,)\]}]*$/.test(value) || /^[a-z]{1,5}[)\]}]+$/i.test(value));
    return !value || code || REFERENCE.test(value) || isCount(prefix, value, offset, whole) ? match : `${prefix}<redacted>`;
  };
  return text
    .replace(TOKEN_ENV, joined)
    .replace(TOKEN_FORM, joined)
    .replace(TOKEN_JOINED, joined)
    .replace(TOKEN_LOOSE, looseToken);
}

const SECRET_ENV_NAME = /(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH)/i;

let envSecrets: string[] | undefined;

function secretEnvValues(): string[] {
  if (!envSecrets) {
    envSecrets = Object.entries(process.env)
      .filter(([k, v]) => SECRET_ENV_NAME.test(k) && typeof v === "string" && v.length >= 8 && !/^([/~]|[A-Za-z]:\\)/.test(v))
      .map(([, v]) => v as string);
  }
  return envSecrets;
}

function redactPrivateKeyText(text: string, inside = false): { text: string; inside: boolean } {
  const delimiter = /-----(BEGIN|END) (?:[A-Z0-9]+ )*PRIVATE KEY-----/g;
  const parts: string[] = [];
  let cursor = 0;
  let blockStart = inside ? 0 : -1;
  for (let match = delimiter.exec(text); match; match = delimiter.exec(text)) {
    if (match[1] === "BEGIN") {
      if (!inside) blockStart = match.index;
      inside = true;
    } else {
      parts.push(text.slice(cursor, inside ? blockStart : cursor), "<redacted>");
      cursor = delimiter.lastIndex;
      blockStart = -1;
      inside = false;
    }
  }
  if (inside) {
    parts.push(text.slice(cursor, blockStart), "<redacted>");
    cursor = text.length;
  }
  parts.push(text.slice(cursor));
  return { text: parts.join(""), inside };
}

function mapPrivateKeyStrings(value: unknown, transform: (text: string) => string, keyTransform: (key: string) => string): unknown {
  if (typeof value === "string") return transform(value);
  if (Array.isArray(value)) return value.map((item) => mapPrivateKeyStrings(item, transform, keyTransform));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [keyTransform(key), mapPrivateKeyStrings(item, transform, keyTransform)]));
  }
  return value;
}

/**
 * Nomes de propriedade são redigidos isoladamente (preservam a estrutura do evento), mas os delimitadores neles
 * movem o estado do bloco: um BEGIN numa chave (ex.: argumentos arbitrários de uma chamada MCP) redige os valores seguintes.
 */
function keyStepper(state: { inside: boolean; ended?: boolean }): (key: string) => string {
  return (key) => {
    if (!/-----(?:BEGIN|END) (?:[A-Z0-9]+ )*PRIVATE KEY-----/.test(key)) return key;
    if (/-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----/.test(key)) state.ended = true;
    state.inside = redactPrivateKeyText(key, state.inside).inside;
    return redactPrivateKeyText(key).text;
  };
}

/** O estado atravessa as strings: um bloco partido entre elementos (ex.: array de linhas) não vaza o corpo. */
function maskPrivateKeys(parsed: unknown): unknown {
  const state = { inside: false };
  return mapPrivateKeyStrings(parsed, (value) => {
    const result = redactPrivateKeyText(value, state.inside);
    state.inside = result.inside;
    return result.text;
  }, keyStepper(state));
}

const SECRET_KEY = new RegExp(`${SECRET_NAME}$`, "i");

function redactPrivateKeys(text: string): string {
  if (!/-----(?:BEGIN|END) (?:[A-Z0-9]+ )*PRIVATE KEY-----/.test(text)) return text;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return redactPrivateKeyText(text).text;
  }
  return JSON.stringify(maskPrivateKeys(parsed));
}

export function createStreamRedactor(): (line: string) => string {
  const state: { inside: boolean; ended?: boolean } = { inside: false };
  return (line) => {
    const wasInside = state.inside;
    state.ended = false;
    const transform = (value: string): string => {
      if (/-----END (?:[A-Z0-9]+ )*PRIVATE KEY-----/.test(value)) state.ended = true;
      const result = redactPrivateKeyText(value, state.inside);
      state.inside = result.inside;
      return result.text;
    };
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      return redact(transform(line));
    }
    const safe = mapPrivateKeyStrings(parsed, transform, keyStepper(state));
    if (wasInside && !state.ended) return JSON.stringify({ redacted: "private-key" });
    return redactJson(JSON.stringify(safe));
  };
}

const AUTH_KEY = /authorization$/i;
const AUTH_VALUE = /^\s*(?:Basic|Bearer|Token|Api-?Key|Negotiate|NTLM|Digest|Hawk|OAuth|AWS4-HMAC-SHA256)\s+\S/i;
/** Valor depois de "Authorization" num par: esquema e credencial, ou código opaco. Caminho (`src`, `src/app.ts`) não é. */
const PAIR_VALUE = /^\s*\S+\s+\S{6,}|^(?=\D*\d)[\w+=~-]{20,}$/;

/**
 * Redige um JSON válido no próprio texto: só troca os valores secretos. Chave repetida, número grande e formatação ficam
 * como chegaram, o que JSON.parse e JSON.stringify não garantem. Sem recursão por nível: aninhamento profundo não estoura.
 */
function redactJson(text: string): string {
  const parts: string[] = [];
  let cursor = 0;
  let header = false; // chave "value" de um objeto de cabeçalho, em qualquer ordem: {"value":"Token …","name":"Authorization"}
  let count = false; // a chave é uma contagem de uso: número fica
  let secret = false; // o valor seguinte pertence a uma chave de segredo
  let auth = "" as "" | "key" | "next" | "list"; // valor de Authorization: depois da chave, depois do nome num par, ou lista
  const put = (start: number, end: number, value: string): void => {
    parts.push(text.slice(cursor, start), JSON.stringify(value));
    cursor = end;
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '"') {
      const start = i++;
      while (text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
      const value = JSON.parse(text.slice(start, i + 1)) as string;
      let after = i + 1;
      while (/\s/.test(text[after] ?? "")) after++;
      let safe: string;
      if (text[after] === ":") {
        safe = redact(value);
        secret = SECRET_KEY.test(value);
        count = COUNT_KEY.test(value);
        header = /^value$/i.test(value);
        auth = AUTH_KEY.test(value) ? "key" : auth === "next" && header ? "key" : "";
      } else {
        safe = value && ((secret && !(count && /^\d+$/.test(value))) || auth === "key" || auth === "list" || ((auth || header) && AUTH_VALUE.test(value)) || (auth && PAIR_VALUE.test(value))) ? "<redacted>" : redact(value);
        if (auth !== "list") auth = safe === value && /^(?:proxy-)?authorization$/i.test(value) ? "next" : "";
        secret = header = false;
      }
      if (safe !== value) put(start, i + 1, safe);
    } else if (/[-\d]/.test(c)) {
      const start = i;
      while (/[-+.\deE]/.test(text[i + 1] ?? "")) i++;
      if (secret && !count) put(start, i + 1, "<redacted>");
      else if (secretEnvValues().includes(text.slice(start, i + 1))) put(start, i + 1, "<redacted:env>");
    } else if (/[[\]{}]/.test(c)) {
      auth = c === "[" && auth === "key" ? "list" : "";
      secret = header = false;
    } else if (c === ",") {
      secret = header = false;
      if (auth === "key") auth = "";
    }
  }
  parts.push(text.slice(cursor));
  return parts.join("");
}

function isJson(text: string): boolean {
  if (!/^\s*[{["]/.test(text)) return false;
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export function redact(text: string): string {
  let out = text;
  for (const value of secretEnvValues()) {
    // Só dígitos num JSON: a marca sem aspas o invalidaria; redactJson troca o número inteiro.
    if (/^\d+$/.test(value) && isJson(out)) continue;
    out = out.split(value).join("<redacted:env>");
  }
  out = redactPrivateKeys(out);
  if (isJson(out)) return redactJson(out);
  try {
    return redactText(out);
  } catch (error) {
    // Um valor de vários MB cheio de escapes estoura a pilha do motor de regex: some o texto inteiro, nunca vaza nem derruba a tarefa.
    if (error instanceof RangeError) return "<redacted>";
    throw error;
  }
}

function redactText(text: string): string {
  let out = text.replace(TOKEN_SPACED, looseToken);
  for (const re of URL_PASSWORD) out = out.replace(re, "$1<redacted>");
  for (const re of URL_TEXT) {
    out = out.replace(re, redactQuery);
  }
  // Credencial Basic é sempre usuário:senha em base64; assim "Basic authentication" fica.
  out = out.replace(BASIC, (match, prefix: string, value: string) => (Buffer.from(value.replaceAll("\\", ""), "base64").includes(":") ? `${prefix}<redacted>` : match));
  for (const re of PATTERNS) {
    out = out.replace(re, (match: string, ...args: unknown[]) => {
      const prefix = args[0];
      if (typeof prefix !== "string" || !match.startsWith(prefix)) return "<redacted>";
      return isCount(prefix, match.slice(prefix.length), args.at(-2) as number, args.at(-1) as string) ? match : `${prefix}<redacted>`;
    });
  }
  return redactTokens(out);
}

export function redactDeep<T>(value: T): T {
  return JSON.parse(redactJson(JSON.stringify(maskPrivateKeys(JSON.parse(JSON.stringify(value)))))) as T;
}
