#!/usr/bin/env node
/**
 * fetch-gallery.mjs — загрузка дополнительных ракурсов видов с Wikimedia Commons
 * для блока «Ракурсы для определения» на странице гриба.
 *
 * Использование:
 *   node scripts/fetch-gallery.mjs blednaya-poganka mukhomor-vonyuchij borovik
 *   node scripts/fetch-gallery.mjs --top
 */

import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import sharp from "sharp";

const GRIBY_RU = "src/griby";
const GRIBY_EN = "src/en/griby";
const GALLERY_DIR = "src/assets/img/mushrooms/gallery";

const WD_API = "https://www.wikidata.org/w/api.php";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
const UA = "griby-site-fetch/1.0 (https://grib.site; contact: dev@grib.site)";

const TOP_SLUGS = [
  "blednaya-poganka",
  "mukhomor-vonyuchij",
  "mukhomor-krasnyj",
  "borovik",
  "lisichka",
  "shampinon",
  "grib-zontik",
  "smorchok",
];

function stripHtml(str) {
  return String(str || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function getJSON(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      return await r.json();
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function findCommonsCategory(latinName) {
  const searchUrl = `${WD_API}?action=wbsearchentities&search=${encodeURIComponent(latinName)}&language=en&format=json`;
  const searchRes = await getJSON(searchUrl);
  const qid = searchRes.search?.[0]?.id;
  if (qid) {
    const entityUrl = `${WD_API}?action=wbgetentities&ids=${qid}&props=claims&format=json`;
    const entity = await getJSON(entityUrl);
    const cat = entity.entities?.[qid]?.claims?.P373?.[0]?.mainsnak?.datavalue?.value;
    if (cat) return cat;
  }
  return latinName;
}

const BAD_RE = /(map|range|distribution|area|diagram|chart|stamp|coin|drawing|illustration|atlas|tafel|bilderatlas|plate|herbarium|exsiccat|microscop|spore|spores|basid|cystid|cook|cooked|soup|dish|fried|salad|basket|logo|icon|symbol|book|page|giant mushroom|dried|market|shop|hexenring|feenring|fairy.?ring)/i;
const GOOD_RE = /(gill|lamell|pore|tube|underside|underneath|volva|ring|annulus|stipe|stem|young|cross|section|cut|bisect|flesh|sporeprint|group|cluster)/i;

function isAllowedLicense(lic) {
  return /(cc|public domain|pd|gfdl)/i.test(lic || "");
}

function scoreCandidate(title, desc, latinName) {
  const text = `${title} ${desc}`;
  if (BAD_RE.test(text)) return -100;
  const [genus, species] = latinName.toLowerCase().split(/\s+/);
  const low = text.toLowerCase();
  const hasSpecies = species && low.includes(species);
  const hasGenus = genus && low.includes(genus);
  if (!hasSpecies && !hasGenus) return -100;
  let score = hasSpecies ? 5 : 0;
  if (GOOD_RE.test(text)) score += 10;
  return score;
}

async function fetchCandidates(latinName, excludeSourceUrl, limit = 2) {
  const category = await findCommonsCategory(latinName);
  const cmUrl = `${COMMONS_API}?action=query&list=categorymembers&cmtitle=${encodeURIComponent("Category:" + category)}&cmtype=file&cmlimit=40&format=json`;
  const cmRes = await getJSON(cmUrl);
  let titles = (cmRes.query?.categorymembers || []).map((m) => m.title);

  if (titles.length < 4) {
    const searchUrl = `${COMMONS_API}?action=query&list=search&srsearch=${encodeURIComponent(`"${latinName}"`)}&srnamespace=6&srlimit=25&format=json`;
    const sRes = await getJSON(searchUrl);
    for (const hit of sRes.query?.search || []) {
      if (!titles.includes(hit.title)) titles.push(hit.title);
    }
  }

  titles = titles.filter((t) => /\.(jpe?g)$/i.test(t) && !BAD_RE.test(t)).slice(0, 35);
  if (titles.length === 0) return [];

  const excludeFile = decodeURIComponent(String(excludeSourceUrl || "").split("File:").pop() || "").replace(/_/g, " ");
  const infoUrl = `${COMMONS_API}?action=query&titles=${encodeURIComponent(titles.join("|"))}&prop=imageinfo&iiprop=url|size|mime|extmetadata&iiurlwidth=1200&format=json`;
  const info = await getJSON(infoUrl);

  const candidates = [];
  for (const page of Object.values(info.query?.pages || {})) {
    const ii = page?.imageinfo?.[0];
    if (!ii || ii.mime !== "image/jpeg") continue;
    if ((ii.width || 0) < 800 || (ii.height || 0) < 500) continue;

    const fileTitle = String(page.title || "").replace(/^File:/, "");
    if (excludeFile && fileTitle.toLowerCase() === excludeFile.toLowerCase()) continue;

    const lic = stripHtml(ii.extmetadata?.LicenseShortName?.value);
    if (!isAllowedLicense(lic)) continue;

    const author = stripHtml(ii.extmetadata?.Artist?.value) || "Wikimedia Commons";
    const desc = stripHtml(ii.extmetadata?.ImageDescription?.value);
    const sc = scoreCandidate(fileTitle, desc, latinName);
    if (sc < 0) continue;

    candidates.push({
      fileTitle,
      downloadUrl: ii.thumburl || ii.url,
      author: author.slice(0, 80),
      license: lic,
      desc: desc.slice(0, 140),
      sourceUrl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(fileTitle.replace(/ /g, "_"))}`,
      score: sc,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates.slice(0, limit);
}

async function saveImage(url, basePathNoExt) {
  let res;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      res = await fetch(url, { headers: { "User-Agent": UA } });
      if (res.ok) break;
      if (res.status === 429 && attempt < 3) {
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      throw new Error(`HTTP ${res.status} for ${url}`);
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
  const buffer = Buffer.from(await res.arrayBuffer());

  await sharp(buffer)
    .resize({ width: 1200, withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toFile(`${basePathNoExt}.jpg`);

  await sharp(buffer)
    .resize({ width: 480, withoutEnlargement: true })
    .webp({ quality: 76, effort: 4 })
    .toFile(`${basePathNoExt}-480.webp`);

  await sharp(buffer)
    .resize({ width: 1200, withoutEnlargement: true })
    .webp({ quality: 78, effort: 4 })
    .toFile(`${basePathNoExt}.webp`);
}

async function processSlug(slug) {
  const ruPath = path.join(GRIBY_RU, `${slug}.md`);
  const enPath = path.join(GRIBY_EN, `${slug}.md`);
  const ruRaw = await fs.readFile(ruPath, "utf8");
  const ruDoc = matter(ruRaw);

  if (Array.isArray(ruDoc.data.gallery) && ruDoc.data.gallery.length > 0) {
    console.log(`  [skip] ${slug} — gallery уже заполнена`);
    return;
  }

  const latin = ruDoc.data.latin_name;
  const picks = await fetchCandidates(latin, ruDoc.data.image_source_url, 2);
  if (picks.length === 0) {
    console.log(`  [warn] ${slug} (${latin}) — подходящие доп. фото не найдены`);
    return;
  }

  await fs.mkdir(GALLERY_DIR, { recursive: true });
  const ruGallery = [];
  const enGallery = [];

  for (let i = 0; i < picks.length; i++) {
    const p = picks[i];
    const fileStem = `${slug}-${i + 2}`;
    const baseOut = path.join(GALLERY_DIR, fileStem);
    await saveImage(p.downloadUrl, baseOut);
    const webPath = `/assets/img/mushrooms/gallery/${fileStem}.jpg`;

    ruGallery.push({
      image: webPath,
      alt: `${ruDoc.data.title} (${latin}) — дополнительный ракурс ${i + 1}`,
      caption: p.desc || `${ruDoc.data.title} — дополнительный ракурс для определения`,
      author: p.author,
      license: p.license,
      source_url: p.sourceUrl,
    });
    enGallery.push({
      image: webPath,
      alt: `${latin} — identification view ${i + 1}`,
      caption: p.desc || `${latin} — additional identification view`,
      author: p.author,
      license: p.license,
      source_url: p.sourceUrl,
    });
    console.log(`  [ok] ${slug} #${i + 2}: ${p.fileTitle} [${p.license}] | ${p.desc}`);
  }

  ruDoc.data.gallery = ruGallery;
  await fs.writeFile(ruPath, matter.stringify(ruDoc.content, ruDoc.data));

  try {
    const enRaw = await fs.readFile(enPath, "utf8");
    const enDoc = matter(enRaw);
    enDoc.data.gallery = enGallery;
    await fs.writeFile(enPath, matter.stringify(enDoc.content, enDoc.data));
  } catch {
    // EN-версия опциональна
  }
}

const args = process.argv.slice(2);
const slugs = args.includes("--top") ? TOP_SLUGS : args;
if (slugs.length === 0) {
  console.log("Укажите слаги видов или --top.");
  process.exit(1);
}

for (const s of slugs) {
  console.log(`→ ${s}`);
  try {
    await processSlug(s);
  } catch (err) {
    console.error(`  [err] ${s}: ${err.message}`);
  }
}
