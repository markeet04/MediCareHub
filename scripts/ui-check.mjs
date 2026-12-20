#!/usr/bin/env node
/**
 * Browser check: signs in as every role through the real login screens, opens
 * every page in that role's sidebar, and reports browser errors, failed API
 * calls (5xx, or 401/403 a page should never trigger) and error panels.
 * Uses the installed Microsoft Edge (playwright-core, no browser download).
 *
 *   node scripts/ui-check.mjs                                   # web at http://localhost:5173
 *   WEB_URL=http://localhost:4300 SHOTS=./shots node scripts/ui-check.mjs
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';

const WEB = process.env.WEB_URL ?? 'http://localhost:5173';
const SHOTS = process.env.SHOTS;
if (!process.env.DEMO_PASSWORD) process.loadEnvFile(new URL('../apps/api/.env', import.meta.url));
const PW = process.env.DEMO_PASSWORD;
if (!PW) throw new Error('Set DEMO_PASSWORD in apps/api/.env first.');
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const ROLES = [
  { user: 'admin', area: 'Administration', card: 'Administrator' },
  { user: 'manager', area: 'Administration', card: 'Management' },
  { user: 'reception', area: 'Front Desk & Services', card: 'Reception' },
  { user: 'lab', area: 'Front Desk & Services', card: 'Lab Technician' },
  { user: 'pharmacy', area: 'Front Desk & Services', card: 'Pharmacist' },
  { user: 'nurse', area: 'Clinical Care', card: 'Nurse' },
  { user: 'dr.sana', area: 'Clinical Care', card: 'Doctor' },
  { user: 'dr.amina', area: 'Clinical Care', card: 'Doctor' },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
let problems = 0;
let pagesChecked = 0;

for (const r of ROLES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  page.setDefaultNavigationTimeout(120_000);
  let current = 'login';
  const issues = [];
  page.on('pageerror', (e) => issues.push(`[${current}] script error: ${e.message}`));
  page.on('console', (m) => {
    // A failed request is reported below with its URL; skip the browser's duplicate line.
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) issues.push(`[${current}] console: ${m.text()}`);
  });
  page.on('response', (res) => {
    const url = res.url();
    if (!url.includes('/api/')) return;
    const s = res.status();
    if (s >= 500) issues.push(`[${current}] ${s} ${url}`);
    // The first silent refresh is expected to 401 before sign-in, and the wrong-role check is deliberate.
    else if ((s === 401 || s === 403) && !url.includes('/auth/')) issues.push(`[${current}] ${s} ${url}`);
  });

  // Sign in the way staff do: area → role → credentials.
  await page.goto(`${WEB}/login`);
  const option = (title) => page.locator('.role-button', { has: page.locator('h3', { hasText: new RegExp(`^${title.replace(/[&]/g, '\\$&')}$`) }) });
  await option(r.area).click();
  await option(r.card).click();
  await page.getByLabel('Username').fill(r.user);
  await page.getByLabel('Password', { exact: true }).fill(PW);
  await page.getByRole('button', { name: /SIGN IN/ }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 60_000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.locator('aside a.nav-link').first().waitFor({ timeout: 60_000 });

  const links = await page.locator('aside a.nav-link').evaluateAll((as) => as.map((a) => ({ href: a.getAttribute('href'), label: a.textContent.trim() })));
  for (const link of links) {
    current = `${r.user} → ${link.label}`;
    await page.goto(WEB + link.href);
    await page.waitForLoadState('networkidle').catch(() => {});
    await page.waitForTimeout(400);
    const body = await page.locator('main').innerText().catch(() => '');
    if (/You don’t have access to this page/.test(body)) issues.push(`[${current}] shows "no access" though it is in the menu`);
    if (await page.locator('main .alert-danger').count()) issues.push(`[${current}] error panel: ${(await page.locator('main .alert-danger').first().innerText()).slice(0, 120)}`);
    if (SHOTS) await page.screenshot({ path: join(SHOTS, `${r.user}-${link.href.replace(/\//g, '_')}.png`) });
    pagesChecked++;
  }

  problems += issues.length;
  console.log(`${issues.length ? 'FAIL' : 'PASS'}  ${r.user.padEnd(10)} ${links.length} pages: ${links.map((l) => l.label).join(', ')}`);
  for (const i of issues) console.log(`        ${i}`);
  await ctx.close();
}

await browser.close();
console.log(`\n${pagesChecked} pages checked, ${problems} problem(s)`);
process.exitCode = problems ? 1 : 0;
