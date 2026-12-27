// Redação de segredos antes de qualquer persistência (logs, artefatos, telemetria).
const ASSIGNED_NAME = "(?:(?:api|access|secret|private)[_-]?key|access[_-]?token|refresh[_-]?token|id[_-]?token|secret|password|authorization)";
const SECRET_NAME = `(?:${ASSIGNED_NAME}|token)`;
const QUERY_NAME = "(?:otp|passwd|pwd|passphrase|pin|sig|signature|session[_-]?id)"; // só como parâmetro de URL
const QUOTED_NAME = `(?:${SECRET_NAME}|(?<=[?&#])${QUERY_NAME})`;
/** Contagem de uso no singular (input_token: 120) não é credencial; no plural, nem casa com `token`. */
const USAGE_COUNT = "(?<![\\w-])(?:[rR]easoning[_-]?|[cC]ached?[_-]?|[rR]ead[_-]?|[wW]rite[_-]?|[cC]reation[_-]?)*(?:[iI]nput|[oO]utput|total|prompt|completion|reasoning|cached|max)(?:[_-]t|T)oken"; // INPUT_TOKEN=… é variável de ambiente
// Cabeçalho de vários parâmetros. Entre aspas ('Authorization: Digest …' ou Authorization="Digest …"), até a aspa que o abriu;
// aspa depois de "=", colada em texto ou seguida de outro parâmetro é interna. Sem aspas, até o fim da linha.
const SCHEMES = "(?:Digest|Hawk|OAuth|AWS4-HMAC-SHA256)";
const quotedHeader = (q: string): string => String.raw`((?:(?<=${q}(?:proxy-)?)authorization\s*:\s*|authorization["']?\s*[:=]\s*${q})${SCHEMES}\s+)`
  + String.raw`[^${q}\\\r\n]*(?:(?:\\.|(?<==)${q}|${q}(?=[\w"'\\]|[ \t]*(?:,[ \t]*)?[\w-]+=))[^${q}\\\r\n]*)*`;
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
  /(authorization[\\"'`\s:=,]+(?:Basic|Token|Api-?Key|Negotiate|NTLM)\s+["']?)[^\s"'`,}\\]+(?:\\\/[^\s"'`,}\\]*)*/gi,
  new RegExp(String.raw`${quotedHeader("'")}|${quotedHeader('"')}|(authorization[\\"'\x60\s:=,]+${SCHEMES}\s+)[^\r\n]+`, "gi"),
  // Valor entre aspas sai inteiro (senha com espaço, vírgula ou aspas escapadas), no JSON e no JSON dentro de uma string.
  // Laço por trecho, não por caractere: um valor de vários MB estouraria a pilha do motor de regex.
  new RegExp(String.raw`(${QUOTED_NAME}"?\s*[:=]\s*")(?!")[^"\\\n]*(?:\\.[^"\\\n]*)*(?=")`, "gi"),
  new RegExp(String.raw`(${QUOTED_NAME}'?\s*[:=]\s*')(?!')[^'\\\n]*(?:\\.[^'\\\n]*)*(?=')`, "gi"),
  // No shell a barra não escapa a aspa simples: em 'senha\' o valor termina ali.
  new RegExp(String.raw`(${SECRET_NAME}\s*=\s*')(?!')[^'\n]+`, "gi"),
  new RegExp(String.raw`(${SECRET_NAME}(?:\\")?\s*[:=]\s*\\")(?!\\")[^"\\\n]*(?:\\\\(?:\\\\|\\"|[^"\\])[^"\\\n]*)*(?=\\")`, "gi"),
  // `\/` é a barra escapada do JSON.
  new RegExp(String.raw`("?${ASSIGNED_NAME}"?\s*[:=]\s*"?)(?=(?:[^"\s,}\\]|\\/){6})[^"\s,}\\]*(?:\\/[^"\s,}\\]*)*`, "gi"),
];

// Senha em URL: usuário:senha@host. Sem "/", "?" e "#", para não confundir porta e caminho (host:3000/@escopo) com senha.
// Apóstrofo faz parte da URL, menos quando é ele que a abre ('postgres://…'); aí só o escapado (\') conta. No shell, `\$` é parte da senha.
const URL_PASSWORD = [
  // No shell, com aspas no meio: postgres://user:"minha senha"@host. Aspa seguida de vírgula ou dois-pontos fecha um campo de JSON.
  /(:\/\/[^\s:/?#"'\\]*:)[^\s/?#"'\\@]*(?:(?:"(?![,:}\]\s])[^"\n]*"|'(?![,:}\]\s])[^'\n]*')[^\s/?#"'\\]*)+(?=@)/g,
  /((?<!'[\w+.-]{1,20}):\\?\/\\?\/[^\s:/?#"\\]*:)[^\s/?#"\\]*(?:\\+[^\s\w/"\\][^\s/?#"\\]*)*(?=@)/g,
  /((?<='[\w+.-]{1,20}):\\?\/\\?\/[^\s:/?#"'\\]*(?:\\'[^\s:/?#"'\\]*)*:)[^\s/?#"'\\]*(?:\\+[^\s\w/"\\][^\s/?#"'\\]*)*(?=@)/g,
];
/** Parâmetro secreto na URL: sai dele até o fim da URL, porque o resto pode ser outro segredo de nome desconhecido. */
const URL_TEXT = [
  /(?<!'[\w+.-]{1,20}):\\?\/\\?\/[^\s"`\\]*(?:\\\/[^\s"`\\]*)*/g,
  /(?<='[\w+.-]{1,20}):\\?\/\\?\/[^\s"'`\\]*(?:\\\/[^\s"'`\\]*)*/g,
  /(?<![\w.%~/-])\/[\w.%~/-]*\?[^\s"'`\\]*/g, // relativa: GET /cb?token=…
];
const QUERY = new RegExp(String.raw`((?<!&)[?&#](?:[\w.%[\]-]*${SECRET_NAME}|${QUERY_NAME}|[\w.%[\]-]+(?==<redacted>))=)([^&#]*)`, "gi");
const BASIC = /(\bBasic\s+)([A-Za-z0-9+/_-]*(?:\\\/[A-Za-z0-9+/_-]*)*={0,2})/gi;

const COUNT_KEY = new RegExp(`${USAGE_COUNT}$`);
/** O que pode vir depois de uma contagem sem aspas: fim, espaço, aspa que fecha ou separador seguido de outro campo. 1234,abc não é contagem. */
const COUNT_END = String.raw`\.?(?:\s|$)|\\*["'](?!\w)|[)\]}]+(?:[\s,;."'\\]|$)|#[a-z-]{0,20}(?:["'\s]|$)|[,;&|](?:$|[\s"'\\{[]|[\w.-]{1,64}\\*["']?\s*[:=])`;
/** Contagem inteira (input_token=120, "input_token": "120/4096"). As regras leem `tokex` no lugar: o nome não casa, e as posições não mudam. */
const COUNT = new RegExp(String.raw`(${USAGE_COUNT.slice(0, -1)})n(\\*["']?\s*[:=]\s*(?:(\\*["'])\d+(?:\/\d+)?\3|\d+(?:\/\d+)?(?=${COUNT_END})))`, "g");
/** Referência inteira a uma variável ou comando ($TOKEN, ${TOKEN}, {token}, $(cmd), ${{ secrets.X }}): não é o segredo. */
const REFERENCE = /^(?:\$\{\{$|\$[A-Za-z_]\w*|\$?\{+[A-Za-z_][\w.]*\}+|\$\([a-z][a-z-]*\)?)[)\]/>;,]*(?:&[\w.-]+=.*)?$/;

// `token` sem aspas é comum em código, e o request.json redigido é relido na retomada. Colado (`token=valor`) sai tudo até o
// espaço ou a aspa, junto com o que estiver colado depois. shortcut: com espaço ou dois-pontos (`token: valor`), só valor com
// dígito ou com 24+ caracteres seguidos sem ponto.
const JOINED_VALUE = String.raw`([^"'\x60\s\\]*(?:(?:\\+(?:[^\r\n"'\x60\\]|["'\x60](?=[^,}\]:\s\\)]|,\w))|'(?=\w))[^"'\x60\s\\]*)*)`; // escape faz parte; `\"` antes de pontuação fecha a string do JSON
const GLUED = new RegExp(JOINED_VALUE, "y");
/** Antes de `token=`: query, aspas, argumento de formulário do curl ou cookie. É atribuição explícita, não código. */
const EXPLICIT = /(?:[?&"'`]|(?:^|\s)(?:-d|-F|--data[\w-]*|--form[\w-]*)[ =]?|(?:export|env|set)\s+|cookie:[^\n]*)[\w.-]*$/i;
/** Variável de ambiente (DEPLOY_TOKEN=…), argumento de formulário do curl e cookie: nunca é código. */
const TOKEN_ENV = new RegExp(String.raw`(TOKEN=(?!=)["'\x60]?)${JOINED_VALUE}`, "g");
const TOKEN_FORM = new RegExp(String.raw`((?:(?:(?<!\S)(?:-[dF][ =]?|--(?:data|form)[\w-]{0,20}[ =])["']?|["'](?:-[dF]|--(?:data|form)[\w-]{0,20})\\*["']\s*,\s*\\*["'])[\w.-]{0,64}token=|token=(?<=(?<!&)&[\w.-]{0,64}token=)|token=(?<=&&[\w.-]{0,64}token=)(?![=>])|(?:access|refresh|id)[_-]?token["']?=(?![=>])["'\x60]?))${JOINED_VALUE}`, "gi");
const COOKIE = /cookie:[^\n]*/gi;
/** export/env/set com opções e outras atribuições antes: `env -i A='x y' token=…`. */
const SHELL_SET = /(?<!\S)(?:export|env|set)(?:\s+(?:-\S+|'[\w.][\w.-]*=[^'\n]*'|"[\w.][\w.-]*=[^"\\\n]*(?:\\[^\n][^"\\\n]*)*"|[\w.][\w.-]*=(?:'[^'\n]*'|"[^"\n]*"|\\[^\n]|[^\s'"\\]+)*))+/gi;
const COOKIE_TOKEN = new RegExp(String.raw`(token=)${JOINED_VALUE}`, "gi");
const ARG = String.raw`(?:[A-Za-z_$][\w$.()[\]]*|\d+)`; // nome, chamada ou número: "9x-Yz" não é argumento
/** Só chamada ou índice completo (token=ler(x); token=tokens[i];) conta como código; o resto é tratado como segredo. */
const CODE = String.raw`[A-Za-z_$][\w$.]*(?:\(["'\x60]|(?:\((?:${ARG}(?:(?:,\s?|\s[+-]\s)${ARG})*)?\)|\[(?:(?:\+\+|--)?[A-Za-z_$][\w$.]*(?:[+-]\d+)?|\d+)\])(?=[;,)\]}.\s"'\x60]|$))`;
const TOKEN_JOINED = new RegExp(String.raw`(token["']?=(?![=>]|${CODE})["'\x60]?)${JOINED_VALUE}`, "gi");
/** Regra à parte: em `token=abc,sessionToken: "valor`, a de cima já consumiu o segundo nome. */
const TOKEN_QUOTED = new RegExp(String.raw`(token["']?\s*[:=]\s*["'\x60])${JOINED_VALUE}`, "gi");
const TOKEN_LOOSE = /(token["']?\s*[:=](?![=>])\s*)(?![A-Za-z_$][\w$.]*(?:\([^\n]{0,200}\)|\([ \t]*$|\[[^\s\]&=]{0,200}\]))([^"'`\s,;&|<>(){}[\]\\]+(?:(?:\\\/|'(?=\w))[^"'`\s,;&|<>(){}[\]\\]*)*(?:[([][^\s"'`]*)?)/gim;
/** Tira pontuação do fim. Laço, e não regex com `+$`, que fica quadrático num valor de vários MB. */
const trimEnd = (value: string, chars: string): string => {
  let end = value.length;
  while (end && chars.includes(value[end - 1]!) && !value.endsWith("<redacted>", end)) end--;
  return value.slice(0, end);
};
const TRAILING = ";,)]}>|&";
/** No shell, 'minha senha'RESTO é uma palavra só: o que vem colado depois da aspa que fecha também é segredo. */
const SHELL_WORD = /["'](?=[^\s,;:)\]}&|<>=\\]|[:=][^\s"'{[\\]|\\+')(?:\\+(?:'|"(?=\w))|'[^'\n]*'|"[^"\n]*"|[^\s'"\\]+|\\+|["'](?=[^\s'"]))*/y;
/** Já redigido: redigir de novo não muda nada. */
const REDACTED = /^["'`]?(?:<redacted>["'`]?)+[;,)\]}>|&]*$/;

/**
 * Trechos a esconder. Toda regra lê o texto original e só marca: a saída de uma nunca esconde da outra o nome do campo vizinho.
 */
function secretSpans(original: string): [number, number][] {
  const text = original.replace(COUNT, "$1x$2");
  const spans: [number, number][] = [];
  /** `keep` decide se o valor (o que vem depois do prefixo) não é segredo; `trailing` é pontuação do texto, não do valor; `glued` esconde também o que vier colado. */
  const mark = (re: RegExp, keep?: (value: string, prefix: string, at: number) => boolean, trailing = "", glued = false): void => {
    let extended = 0;
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      if (!m[0]) { re.lastIndex++; continue; }
      const group = m.slice(1).find((g) => g !== undefined);
      const prefix = group !== undefined && m[0].startsWith(group) ? group : "";
      let value = m[0].slice(prefix.length);
      if (!value) continue;
      const start = m.index + prefix.length;
      // Valor longo nunca é exceção: teria de ser relido campo a campo, em tempo quadrático.
      if (value.length < 200 && (REDACTED.test(value) || keep?.(value, prefix, m.index))) {
        if (prefix) re.lastIndex = start; // o valor que fica pode conter o nome do próximo campo
        continue;
      }
      if (glued) {
        GLUED.lastIndex = start + value.length;
        value += GLUED.exec(text)![0];
      }
      const end = start + (trimEnd(value, trailing).length || value.length);
      spans.push([start, end]);
      // O fim do valor pode ser o nome do próximo campo (a=1&password= valor): relê só ele, para o tempo seguir linear.
      if (prefix && !/["'`]$/.test(prefix)) re.lastIndex = Math.max(start, start + value.length - 64);
      if (end <= extended) continue;
      SHELL_WORD.lastIndex = end;
      if (SHELL_WORD.test(text)) spans.push([end + 1, extended = SHELL_WORD.lastIndex]); // a aspa que fecha fica: redigir de novo não muda nada
    }
  };
  for (const re of PATTERNS) mark(re);
  for (const re of URL_PASSWORD) mark(re);
  for (const re of URL_TEXT) {
    for (const url of text.matchAll(re)) {
      for (const param of url[0].matchAll(QUERY)) {
        const rest = url[0].slice(param.index + param[1]!.length);
        if (!param[2] || REDACTED.test(rest) || REFERENCE.test(param[2])) continue;
        const start = url.index + param.index + param[1]!.length;
        spans.push([start, Math.max(start + 1, url.index + trimEnd(url[0], TRAILING).length)]);
        break;
      }
    }
  }
  // Credencial Basic é sempre usuário:senha em base64; assim "Basic authentication" fica.
  mark(BASIC, (value) => !Buffer.from(value.replaceAll("\\", ""), "base64").includes(":"));
  const joined = (value: string, prefix: string, at: number): boolean => {
    const word = trimEnd(value, ";,)]}");
    if (REFERENCE.test(value) || /^(?:null|true|false|undefined|None)?$/.test(word)) return true;
    // Palavra curta seguida de `;`, `,` ou `)` é nome de variável em código, se nada disser que é atribuição.
    return word !== value && word.length < 6 && /^[a-z]+$/i.test(word) && !/^(?:TOKEN=|-)/.test(prefix) && !EXPLICIT.test(text.slice(Math.max(0, at - 200), at));
  };
  for (const re of [TOKEN_ENV, TOKEN_FORM]) mark(re, (value) => REFERENCE.test(value), ";,"); // aqui null e false são texto, não código
  for (const re of [TOKEN_JOINED, TOKEN_QUOTED]) mark(re, joined, ";,");
  for (const header of [...text.matchAll(COOKIE), ...text.matchAll(SHELL_SET)]) {
    for (const cookie of header[0].matchAll(COOKIE_TOKEN)) {
      const value = trimEnd(cookie[2]!, ";,");
      if (!value) continue;
      const start = header.index + cookie.index + cookie[1]!.length;
      if (!REDACTED.test(value) && !REFERENCE.test(value)) spans.push([start, start + value.length]);
    }
  }
  mark(TOKEN_LOOSE, (value) => REFERENCE.test(value) || value.length < 6 || !(/\d/.test(value) || /[\w+/~\\-]{24,}/.test(value)), TRAILING, true);
  return spans;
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
  let list = 0; // dentro da lista de uma chave de segredo ({"password":["a",1]}): some tudo até ela fechar
  let form = false; // o argumento anterior da lista é -d ou --form: ["-d","token=…"]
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
        safe = value && (list > 0 || (secret && !(count && /^\d+$/.test(value))) || auth === "key" || auth === "list" || ((auth || header) && AUTH_VALUE.test(value)) || (auth && PAIR_VALUE.test(value))) ? "<redacted>" : form && !(/^\s*[{[]/.test(value) && isJson(value)) ? redact(`-d ${value}`).slice(3) : redact(value);
        form = /^(?:-[dF]|--(?:data|form)[\w-]*)$/.test(value);
        if (auth !== "list") auth = safe === value && /^(?:proxy-)?authorization$/i.test(value) ? "next" : "";
        secret = header = false;
      }
      if (safe !== value) put(start, i + 1, safe);
    } else if (/[-\d]/.test(c)) {
      const start = i;
      while (/[-+.\deE]/.test(text[i + 1] ?? "")) i++;
      if (list > 0 || (secret && !count)) put(start, i + 1, "<redacted>");
      else if (secretEnvValues().includes(text.slice(start, i + 1))) put(start, i + 1, "<redacted:env>");
    } else if (/[[\]{}]/.test(c)) {
      if (list > 0 || (c === "[" && secret && !count)) list += /[[{]/.test(c) ? 1 : -1;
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
  const parts: string[] = [];
  let cursor = 0; // fim do que já saiu
  let last = -1; // fim do último trecho escondido: vizinho encostado não repete a marca
  for (const [start, end] of secretSpans(text).sort((a, b) => a[0] - b[0])) {
    if (end <= cursor) continue;
    if (start > cursor || last < 0) parts.push(text.slice(cursor, start));
    if (start > last || last < 0) parts.push("<redacted>");
    cursor = last = end;
  }
  parts.push(text.slice(cursor));
  return parts.join("");
}

export function redactDeep<T>(value: T): T {
  return JSON.parse(redactJson(JSON.stringify(maskPrivateKeys(JSON.parse(JSON.stringify(value)))))) as T;
}
