import { expect, type FileChooser, type Page } from '@playwright/test';

/** Chooses files as a person does, by "adicionar fotos", which only opens once the page wakes up. */
export async function choosePhotos(
  page: Page,
  files: Parameters<FileChooser['setFiles']>[0],
): Promise<void> {
  await expect(async () => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 1_000 }),
      page.getByRole('button', { name: 'adicionar fotos' }).click(),
    ]);
    await chooser.setFiles(files);
  }).toPass();
}
