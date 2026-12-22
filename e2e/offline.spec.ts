import {
  type APIRequestContext,
  expect,
  type Page,
  test,
  type WebSocketRoute,
} from '@playwright/test';

const SYNC = 'http://localhost:8787';

async function newRoom(request: APIRequestContext) {
  const res = await request.post(`${SYNC}/api/rooms`);
  return (await res.json()) as { roomId: string; editKey: string; viewKey: string };
}

const status = (page: Page) => page.getByTestId('conn-status');
const online = (page: Page) =>
  expect(status(page)).toHaveAttribute('data-status', 'online', { timeout: 20_000 });

/** Puts a switch between the page and the sync server. */
async function wire(page: Page) {
  let up = true;
  const open = new Set<WebSocketRoute>();
  await page.routeWebSocket(/\/parties\/room\//, (ws) => {
    if (!up) {
      void ws.close({ code: 1001 });
      return;
    }
    open.add(ws);
    ws.connectToServer();
  });
  return {
    cut() {
      up = false;
      for (const ws of open) void ws.close({ code: 1001 });
      open.clear();
    },
    restore() {
      up = true;
    },
  };
}

async function sticky(page: Page, x: number, y: number, text: string) {
  await page.keyboard.press('s');
  await page.mouse.click(x, y);
  await page.keyboard.type(text);
  await page.keyboard.press('Escape');
}

test('edits made offline are counted, survive a reload and reach the others on return', async ({
  page,
  browser,
  request,
}) => {
  const { roomId, editKey } = await newRoom(request);
  const url = `/r/${roomId}#k=${editKey}`;
  const net = await wire(page);
  await page.goto(url);
  await online(page);
  net.cut();
  await expect(status(page)).toHaveText('Offline');
  await sticky(page, 420, 320, 'Written offline');
  await expect(status(page)).toHaveText(/Offline · \d+ pending/);
  await page.reload();
  await expect(page.getByText('Written offline')).toBeVisible();
  await expect(status(page)).toHaveAttribute('data-status', 'offline');

  net.restore();
  await online(page);
  const peer = await (await browser.newContext()).newPage();
  await peer.goto(url);
  await expect(peer.getByText('Written offline')).toBeVisible({ timeout: 20_000 });
  await peer.context().close();
});

test('a viewer who has been here before is read-only offline too', async ({ page, request }) => {
  const { roomId, viewKey } = await newRoom(request);
  const net = await wire(page);
  await page.goto(`/r/${roomId}#k=${viewKey}`);
  await online(page);
  await expect(page.getByTestId('tool-sticky')).toHaveCount(0);
  net.cut();
  await page.reload();
  await expect(status(page)).toHaveAttribute('data-status', 'offline');
  await sticky(page, 420, 320, 'Not allowed');
  await expect(page.locator('[data-shape-id]')).toHaveCount(0);
});

test('a tab keeps working after another tab deletes the local copy', async ({
  page,
  context,
  request,
}) => {
  const { roomId, editKey } = await newRoom(request);
  const other = await context.newPage();
  const errors: string[] = [];
  other.on('pageerror', (e) => errors.push(e.message));
  for (const p of [page, other]) {
    await p.goto(`/r/${roomId}#k=${editKey}`);
    await online(p);
  }
  await page.evaluate(
    (name) =>
      new Promise((resolve) => {
        indexedDB.deleteDatabase(name).onsuccess = resolve;
      }),
    `relay:${roomId}`,
  );
  await other.bringToFront();
  await sticky(other, 420, 320, 'Still here');
  await expect(page.getByText('Still here')).toBeVisible();
  expect(errors).toEqual([]);
});

test("/r/demo opens today's seeded board, and an old demo link offers it", async ({ page }) => {
  await page.goto('/r/demo');
  await expect(page).toHaveURL(/\/r\/demo-\d+/);
  await online(page);
  await expect(page).toHaveTitle('Sprint 14 Retro · Relay');
  await expect(page.getByText('Cap PR reviewers at two')).toBeVisible();

  await page.goto('/r/demo-1');
  await expect(page.getByTestId('status-notice')).toHaveAttribute('data-action', 'demo');
  await page.getByRole('link', { name: "Open today's board" }).click();
  await expect(page).toHaveURL(/\/r\/demo-\d{2,}/);
  await online(page);
});
