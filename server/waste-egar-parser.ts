import {
  EGAR_FIELD_KEYS, type EgarBasis, type EgarCandidate, type EgarField, type EgarFieldKey,
  type EgarWarning, type WasteEgarExtraction,
} from "../shared/waste-egar";

const MAX_TEXT = 500_000;
const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[\u00a0\u202f]/g, " ");
const missing = (raw: string) => /^(?:|[-–—]|n\/?a|nao (?:indicado|aplicavel)|sem (?:dados|correcao))$/i.test(normalize(raw.trim()));
const rank: Record<EgarBasis, number> = { document: 1, estimated: 1, initial: 1, received: 2, corrected: 3, proposed: 4 };
type Role = "producer" | "transporter" | "recipient";

/** Calendar dates, not JS's silently rolled-over dates; transport date is never replaced by issue date. */
export function parseEgarDate(raw: string): string | null {
  const text = raw.trim();
  const iso = /^(\d{4})[\/-](\d{2})[\/-](\d{2})(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.exec(text);
  const pt = /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$/.exec(text);
  if (!iso && !pt) return null;
  const year = Number(iso?.[1] ?? pt?.[3]);
  const month = Number(iso?.[2] ?? pt?.[2]);
  const day = Number(iso?.[3] ?? pt?.[1]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 2000 || year > 2100 || date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** Normalise ONLY explicitly declared mass units. A bare value, volume, or ambiguous thousands is not tonnes. */
export function parseEgarMass(raw: string, label: string): Pick<EgarCandidate, "value" | "unit" | "warning"> {
  const text = normalize(raw.trim());
  const match = /^([+\d][\d .,]*?)\s*(kg|quilogramas?|t|ton|toneladas?|tonnes?)?$/.exec(text);
  if (!match) return { value: null, warning: /m3|m³|litro|\bl\b/.test(text) ? "unknown_unit" : "invalid_value" };
  const suffix = match[2];
  const labelUnit = /\((kg|quilogramas?|t|ton|toneladas?|tonnes?)\)/.exec(normalize(label))?.[1];
  const getUnit = (unit?: string): "kg" | "t" | undefined => unit ? /^(kg|quilograma)/.test(unit) ? "kg" : "t" : undefined;
  const unit = getUnit(suffix) ?? getUnit(labelUnit);
  if (!unit || (suffix && labelUnit && getUnit(suffix) !== getUnit(labelUnit))) return { value: null, warning: "unknown_unit" };
  let number = match[1].trim();
  if (number.includes(" ")) {
    if (!/^\d{1,3}(?: \d{3})+(?:[.,]\d+)?$/.test(number)) return { value: null, unit, warning: "invalid_value" };
    number = number.replace(/ /g, "");
  }
  if (number.includes(",") && number.includes(".")) {
    if (!/^\d{1,3}(?:\.\d{3})+,\d+$/.test(number)) return { value: null, unit, warning: "ambiguous_number" };
    number = number.replace(/\./g, "").replace(",", ".");
  } else {
    if (/^\d{1,3}\.\d{3}$/.test(number)) return { value: null, unit, warning: "ambiguous_number" };
    if (!/^\d+(?:[.,]\d+)?$/.test(number)) return { value: null, unit, warning: "invalid_value" };
    number = number.replace(",", ".");
  }
  const value = Number(number);
  const tonnes = unit === "kg" ? value / 1000 : value;
  if (!Number.isFinite(tonnes) || tonnes < 0) return { value: null, unit, warning: "invalid_value" };
  return { value: String(tonnes), unit };
}

function select(candidates: EgarCandidate[]): EgarField {
  const available = candidates.filter(candidate => !missing(candidate.raw));
  if (!available.length) return { value: null, status: "missing", basis: null, candidates };
  const highest = Math.max(...available.map(candidate => rank[candidate.basis]));
  const effective = available.filter(candidate => rank[candidate.basis] === highest);
  const basis = effective[0].basis;
  // Do not silently use the old value if a proposed/invalid correction exists.
  if (basis === "proposed") return { value: null, status: "pending", basis, candidates };
  if (effective.some(candidate => candidate.value === null)) return { value: null, status: "invalid", basis, candidates };
  if (new Set(effective.map(candidate => `${candidate.value}|${candidate.hazardous ?? ""}`)).size > 1)
    return { value: null, status: "conflict", basis, candidates };
  return { value: effective[0].value, status: "extracted", basis, candidates };
}

/** Parse only anchored labels. This is a preview, not SILIAMB verification or proof of weighing/treatment. */
export function parseWasteEgarText(text: string): WasteEgarExtraction {
  if (typeof text !== "string" || text.length > MAX_TEXT) throw new Error("Texto e-GAR inválido ou demasiado extenso.");
  const candidates = Object.fromEntries(EGAR_FIELD_KEYS.map(key => [key, [] as EgarCandidate[]])) as Record<EgarFieldKey, EgarCandidate[]>;
  let role: Role | null = null;
  let section: EgarBasis = "initial";
  let acceptedCorrection = false;
  const pages = text.replace(/\r\n?/g, "\n").split("\f");
  let finalColumn: number | null = null;
  const recognized = /\be\s*[-–]?\s*gar\b|guia\s+(?:eletronica\s+)?de\s+acompanhamento\s+de\s+residuos/.test(normalize(text));
  pages.forEach((page, pageIndex) => {
    const lines = page.split("\n");
    lines.forEach((original, lineIndex) => {
      const line = original.trim();
      if (!line) return;
      const norm = normalize(line);
      const add = (key: EgarFieldKey, label: string, raw: string, basis: EgarBasis, value: string | null, extra: Partial<EgarCandidate> = {}) => {
        candidates[key].push({ label, raw, value, page: pageIndex + 1, line: lineIndex + 1, basis, ...extra });
      };
      // Actual APA export uses fixed-width layout, two waste columns and entity/transport tables.
      if (/dados originais/.test(norm) && /dados finais\/corrigidos/.test(norm)) {
        finalColumn = normalize(original).indexOf("dados finais/corrigidos");
        role = null;
        return;
      }
      const documentCode = /^(c[oó]digo documento|c[oó]digo verifica[cç][aã]o)\s{2,}(\S+)/i.exec(line);
      if (documentCode) {
        add(/documento/i.test(documentCode[1]) ? "number" : "code", documentCode[1], documentCode[2], "document", /^[A-Za-z0-9._-]{2,100}$/.test(documentCode[2]) ? documentCode[2] : null);
        return;
      }
      if (/^operador de gestao de residuos$/.test(norm)) { role = "recipient"; finalColumn = null; section = "received"; return; }
      if (role && /^(?:nif\/nipc|organizacao|estabelecimento)\s{2,}/.test(norm)) {
        const parts = line.split(/\s{2,}/);
        const raw = parts[1] ?? "";
        if (/^nif/.test(norm)) add(`${role}Nif`, parts[0], raw, "document", /^\d{9}$/.test(raw) ? raw : null);
        else if (/^organizacao/.test(norm)) add(`${role}Name`, parts[0], raw, "document", raw || null);
        else {
          const apa = /\bAPA\d+\b/i.exec(raw)?.[0];
          if (apa) add(`${role}Apa`, parts[0], apa, "document", apa);
        }
        return;
      }
      if (role === "transporter" && /nif\/nipc/.test(norm) && /organizacao/.test(norm) && /data inicio transporte/.test(norm)) {
        lines.slice(lineIndex + 1, lineIndex + 7).forEach((transportLine, offset) => {
          const parts = transportLine.trim().split(/\s{2,}/);
          if (parts.length !== 6 || !/^\d+$/.test(parts[0]) || !/^\d{9}$/.test(parts[1])) return;
          const transportDate = parseEgarDate(parts[4]);
          if (!transportDate) return;
          const provenance = { line: lineIndex + offset + 2 };
          add("transporterNif", "NIF/NIPC · transportador", parts[1], "document", parts[1], provenance);
          add("transporterName", "ORGANIZAÇÃO · transportador", parts[2], "document", parts[2], provenance);
          add("transportDate", "DATA INÍCIO TRANSPORTE", parts[4], "document", transportDate, provenance);
        });
        return;
      }
      if (finalColumn !== null && /^(?:designacao|quantidade \(kg\)|codigo ler)\s{2,}/.test(norm)) {
        const label = line.split(/\s{2,}/)[0];
        const key: EgarFieldKey = /^designacao/.test(norm) ? "designation" : /^codigo/.test(norm) ? "lerCode" : "quantity";
        let values: string[] = [];
        if (key === "quantity") {
          values = Array.from(line.matchAll(/\d+(?:[.,]\d+)?\s*\([^)]*\)/g), match => match[0]);
        } else if (key === "lerCode") {
          values = Array.from(line.matchAll(/\b\d{6}\*?(?=\s+-)/g), match => match[0]);
        } else {
          const cells = line.split(/\s{2,}/);
          values = cells.length === 3 ? cells.slice(1) : [];
        }
        if (values.length !== 2) {
          add(key, label, line.slice(label.length).trim(), "corrected", null, { warning: "invalid_value" });
        } else values.forEach((raw, index) => {
          const basis: EgarBasis = index ? "corrected" : "initial";
          if (key === "quantity") {
            const amount = raw.replace(/\s*\([^)]*\)$/, "");
            const mass = parseEgarMass(amount, label);
            add(key, `${label} · ${index ? "DADOS FINAIS/CORRIGIDOS" : "DADOS ORIGINAIS"}`, raw, basis, mass.value, mass);
          } else if (key === "lerCode") add(key, `${label} · ${index ? "DADOS FINAIS/CORRIGIDOS" : "DADOS ORIGINAIS"}`, raw, basis, raw.replace("*", ""), { hazardous: raw.endsWith("*") });
          else add(key, `${label} · ${index ? "DADOS FINAIS/CORRIGIDOS" : "DADOS ORIGINAIS"}`, raw, basis, raw || null);
        });
        return;
      }
      // A correction section must explicitly say accepted/confirmed; an unqualified proposal stays pending.
      if (/^(?:\d+[.)]\s*)?(?:correcoes?|dados corrigidos|proposta de correcao)(?:\s*[-–:]\s*(?:aceit[ae]s?|confirmad[ao]s?|pendente|propost[ao]))?$/.test(norm)) {
        section = "proposed";
        acceptedCorrection = /aceit[ae]|confirmad/.test(norm);
        role = null;
        return;
      }
      if (section === "proposed" && /^(?:estado (?:da correcao|de correcao)|correcao)\s*:\s*(?:aceit[ae]|confirmad[ao])$/.test(norm)) {
        acceptedCorrection = true;
        return;
      }
      if (/^(?:\d+[.)]\s*)?(?:dados (?:do |de )?)?(?:produtor(?:\/detentor)?|detentor)\s*:?$/.test(norm)) { role = "producer"; section = "initial"; return; }
      if (/^(?:\d+[.)]\s*)?(?:dados (?:do |de )?)?transportador\s*:?$/.test(norm)) { role = "transporter"; finalColumn = null; section = "initial"; return; }
      if (/^(?:\d+[.)]\s*)?(?:dados (?:do |de )?)?(?:destinatario|recetor|operador de rececao)\s*:?$/.test(norm)) { role = "recipient"; section = "received"; return; }
      if (/^(?:\d+[.)]\s*)?(?:dados (?:do |de )?)?(?:residuo|transporte)\s*:?$/.test(norm)) { role = null; section = "initial"; return; }
      const labelMatch = /^(N\.?[º°o]\s*(?:da\s+)?(?:e[- ]?GAR|guia)|N[úu]mero\s*(?:da\s+)?(?:e[- ]?GAR|guia)|e[- ]?GAR\s*(?:N\.?[º°o]|n[úu]mero)|(?:C[oó]digo\s+(?:(?:da|de)\s+)?)?(?:e[- ]?GAR|c[oó]digo de verifica[cç][aã]o)|C[oó]digo\s*(?:da\s+)?guia|Data(?:\/hora)?\s*(?:(?:de|do)\s*)?(?:emiss[aã]o|(?:in[ií]cio\s+(?:do\s+)?)?transporte)|(?:C[oó]digo\s+)?LER(?:\s+(?:inicial|corrigido|recebido|proposto))?|Designa[cç][aã]o(?:\s+(?:inicial|corrigida|recebida|proposta))?|(?:Quantidade|Peso)(?:\s+(?:inicial|estimad[ao]|corrigid[ao]|recebid[ao]|propost[ao]))?(?:\s*\([^)]*\))?|(?:Nome|Denomina[cç][aã]o|NIF|NIPC|C[oó]digo APA|APA)(?:\s+(?:(?:do|de)\s+)?(?:produtor|detentor|transportador|destinat[aá]rio|recetor))?)\s*(?::|\s{2,})\s*(.*)$/i.exec(line);
      if (!labelMatch) return;
      const label = labelMatch[1];
      const labelNorm = normalize(label);
      let raw = labelMatch[2].trim();
      if (/^e[- ]?gar$/.test(labelNorm) && /^guia eletronica de acompanhamento de residuos/.test(normalize(raw))) return;
      // A value may be on the next line, but do not consume another labelled field/header.
      if (!raw) {
        const next = lines[lineIndex + 1]?.trim() ?? "";
        if (next && !/:/.test(next) && !/^(dados|correcoes|produtor|transportador|destinatario)\b/.test(normalize(next))) raw = next;
      }
      let key: EgarFieldKey | null = null;
      let basis: EgarBasis = "document";
      if (/^(?:n\.?[º°o]\s|numero\s)|^e[- ]?gar\s+(?:n\.?[º°o]|numero)/.test(labelNorm)) key = "number";
      else if (/^(?:codigo|e[- ]?gar)/.test(labelNorm) && !/ler|apa/.test(labelNorm)) key = "code";
      else if (/^data/.test(labelNorm)) key = /emissao/.test(labelNorm) ? "issueDate" : "transportDate";
      else if (/ler|^designacao|^quantidade|^peso/.test(labelNorm)) {
        key = /ler/.test(labelNorm) ? "lerCode" : /^designacao/.test(labelNorm) ? "designation" : "quantity";
        basis = section;
        if (/estimad/.test(labelNorm)) basis = "estimated";
        else if (/inicial/.test(labelNorm)) basis = "initial";
        else if (/recebid/.test(labelNorm)) basis = "received";
        else if (/propost/.test(labelNorm)) basis = "proposed";
        else if (/corrigid/.test(labelNorm)) basis = section === "proposed" && !acceptedCorrection ? "proposed" : "corrected";
        else if (section === "proposed") basis = acceptedCorrection ? "corrected" : "proposed";
      } else {
        const explicitRole: Role | null = /produtor|detentor/.test(labelNorm) ? "producer" : /transportador/.test(labelNorm) ? "transporter" : /destinatario|recetor/.test(labelNorm) ? "recipient" : null;
        const entity = explicitRole ?? role;
        if (entity) key = `${entity}${/nif|nipc/.test(labelNorm) ? "Nif" : /apa/.test(labelNorm) ? "Apa" : "Name"}` as EgarFieldKey;
      }
      if (!key) return;
      let value: string | null = missing(raw) ? null : raw;
      const candidate: EgarCandidate = { label, raw, value, page: pageIndex + 1, line: lineIndex + 1, basis };
      if (value !== null) {
        if (key === "transportDate" || key === "issueDate") candidate.value = parseEgarDate(raw);
        else if (key === "lerCode") {
          const ler = /^(\d{2})\s*(\d{2})\s*(\d{2})\s*(\*)?$/.exec(raw);
          candidate.value = ler ? `${ler[1]}${ler[2]}${ler[3]}` : null;
          candidate.hazardous = !!ler?.[4];
        } else if (key === "quantity") Object.assign(candidate, parseEgarMass(raw, label));
        else if (key.endsWith("Nif")) candidate.value = /^\d{9}$/.test(raw) ? raw : null;
        else if (key === "number" || key === "code" || key.endsWith("Apa")) candidate.value = /^[A-Za-z0-9][A-Za-z0-9._\/-]{1,99}$/.test(raw) ? raw : null;
        else candidate.value = raw.length <= 255 ? raw : null;
        if (candidate.value === null && !candidate.warning) candidate.warning = "invalid_value";
      }
      candidates[key].push(candidate);
    });
  });
  const fields = Object.fromEntries(EGAR_FIELD_KEYS.map(key => [key, select(candidates[key])])) as WasteEgarExtraction["fields"];
  const warnings = new Set<EgarWarning>();
  if (!recognized) warnings.add("not_egar");
  EGAR_FIELD_KEYS.forEach(key => {
    const field = fields[key];
    field.candidates.forEach(candidate => { if (candidate.warning) warnings.add(candidate.warning); });
    if (field.status === "conflict") warnings.add("conflicting_values");
    if (field.status === "pending") warnings.add("pending_correction");
  });
  // Never carry an initial waste description over to a different corrected LER.
  const initialLer = candidates.lerCode.filter(candidate => candidate.basis === "initial").map(candidate => candidate.value);
  if (fields.lerCode.basis === "corrected" && initialLer.some(value => value !== null && value !== fields.lerCode.value) && fields.designation.basis !== "corrected") {
    fields.designation = { ...fields.designation, value: null, status: "missing" };
    warnings.add("initial_designation_not_reused");
  }
  const required = [fields.number, fields.transportDate, fields.lerCode, fields.quantity];
  if (required.some(field => field.status === "missing")) warnings.add("missing_required");
  const unsafe = Object.values(fields).some(field => ["invalid", "conflict", "pending"].includes(field.status));
  return { version: 1, recognized, fields, warnings: Array.from(warnings), requiresReview: true,
    readyForPrefill: recognized && required.every(field => field.status === "extracted") && !unsafe };
}

/** Local PDF text extraction only, no AI/network/storage. Temporary files are cleaned by the existing extractor. */
export async function parseWasteEgarPdf(buffer: Buffer): Promise<WasteEgarExtraction> {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > 10 * 1024 * 1024 ||
      !buffer.subarray(0, 1024).includes(Buffer.from("%PDF-")) ||
      !buffer.subarray(Math.max(0, buffer.length - 1024)).includes(Buffer.from("%%EOF")))
    throw new Error("Carregue um PDF válido até 10 MB.");
  const { extractDocumentText } = await import("./image-extractor");
  const text = await extractDocumentText(buffer, "egar-preview.pdf");
  return parseWasteEgarText(text);
}
