#!/usr/bin/env node
// Check both the source data and what readers actually receive from Eleventy.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const matter = require('gray-matter');
const months = require('../src/_data/fieldCalendar.json');
const groups = require('../src/_data/fieldComparisons.json');

const read = route => fs.readFileSync('_site' + route + 'index.html', 'utf8');
function load(prefix) {
  const dir = 'src' + prefix + '/griby/';
  const entries = new Map();
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort()) {
    const {data, content} = matter.read(dir + file);
    assert.doesNotMatch(content, /^image(?:_\w+)?:/m, dir + file + ': photo metadata in article');
    for (const field of ['title', 'latin_name', 'habitat', 'season', 'summary']) {
      assert(data[field]?.trim(), dir + file + ': missing ' + field);
    }
    data.months ??= [];
    data.year_round ??= false;
    assert(data.months.every(m => Number.isInteger(m) && m >= 1 && m <= 12), file);
    assert.equal(new Set(data.months).size, data.months.length, file);
    entries.set(file.slice(0, -3), data);
  }
  return entries;
}

const ru = load('');
const en = load('/en');
assert(ru.size);
assert.deepEqual([...en.keys()], [...ru.keys()], 'Missing species translation');
for (const [slug, original] of ru) {
  for (const field of ['latin_name', 'ecology', 'status', 'months', 'year_round']) {
    assert.deepEqual(en.get(slug)[field], original[field], slug + ': translations differ on ' + field);
  }
}
assert.equal(months.length, 12);
months.forEach(({slug}, i) => {
  const d = ru.get(slug);
  assert(d && (d.year_round || d.months.includes(i + 1)), slug + ': unavailable in month ' + (i + 1));
});
const comparisons = new Set();
for (const {items} of groups) {
  assert(items.length >= 2);
  for (const {slug} of items) {
    assert(ru.has(slug) && !comparisons.has(slug), slug + ': unknown or duplicate comparison');
    comparisons.add(slug);
  }
}

for (const [prefix, entries] of [['', ru], ['/en', en]]) {
  const catalog = read(prefix + '/griby/');
  const calendar = read(prefix + '/sezon/');
  const catalogUrls = new Set([...catalog.matchAll(/href="([^"]+)"/g)].map(m => m[1]));
  const filterValues = new Set([...catalog.matchAll(/data-value="([^"]+)"/g)].map(m => m[1]));
  for (const page of [catalog, calendar]) assert(!page.includes('fallback-illustration.svg'), prefix + ': missing photo');
  const chips = [...calendar.matchAll(/<a [^>]*class="season-chip [^>]+>/g)].map(([tag]) => tag);
  assert.equal(chips.length, entries.size, prefix + ': calendar count');
  const byUrl = new Map(chips.map(tag => [tag.match(/href="([^"]+)"/)[1], tag]));
  for (const [slug, d] of entries) {
    const route = prefix + '/griby/' + slug + '/';
    const html = read(route);
    const photo = d.image ? d : ru.get(slug);
    for (const key of ['image','image_author','image_source_url','image_license']) assert(photo[key], route + key);
    assert(fs.existsSync('_site' + photo.image) && html.includes('src="' + photo.image + '"'), route + ': missing photo');
    assert(html.includes('class="image-caption"'), route + ': missing photo credit');
    assert(catalogUrls.has(route), route + ': missing catalog card');
    for (const field of ['status', 'ecology']) {
      assert(filterValues.has(d[field]), route + ': no filter for ' + d[field]);
    }
    const chip = byUrl.get(route);
    const allYear = d.year_round || d.months.length === 12;
    assert(chip && chip.includes('data-months="' + d.months.join(',') + '"'), route + ': calendar dates');
    assert(chip.includes('data-perennial="' + (allYear ? 'yes' : 'no') + '"'), route + ': year round');
    assert.equal((html.match(/class="in-season"/g) || []).length, allYear ? 12 : d.months.length, route);
    assert.equal(html.includes('id="compare"'), comparisons.has(slug), route);
  }
}
console.log('[check-catalog] OK — ' + ru.size + ' species × 2 languages, 12 months, ' + comparisons.size + ' comparison pages per language');
