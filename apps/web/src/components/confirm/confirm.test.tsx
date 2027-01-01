import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmProvider, useConfirm, type ConfirmOptions } from './index';

function Harness({
  options,
  onResult,
  secondOptions,
}: {
  options: ConfirmOptions;
  onResult: (result: boolean) => void;
  secondOptions?: ConfirmOptions;
}) {
  const confirm = useConfirm();
  return (
    <div>
      <button
        type="button"
        onClick={async () => {
          const ok = await confirm(options);
          onResult(ok);
        }}
      >
        Buka Konfirmasi
      </button>
      {secondOptions && (
        <button
          type="button"
          onClick={() => {
            void confirm(options).then(onResult);
            void confirm(secondOptions).then(onResult);
          }}
        >
          Buka Antrean
        </button>
      )}
    </div>
  );
}

afterEach(() => {
  cleanup();
  document.body.style.overflow = '';
});

describe('Global ConfirmDialog + useConfirm', () => {
  it('resolves true when confirm button is clicked and locks/unlocks body scroll', async () => {
    const user = userEvent.setup();
    const results: boolean[] = [];

    render(
      <ConfirmProvider>
        <Harness
          options={{
            title: 'Simpan Perubahan?',
            message: 'Data akan langsung diperbarui di server.',
            confirmText: 'Ya, Simpan',
            cancelText: 'Batal',
            variant: 'primary',
          }}
          onResult={(r) => results.push(r)}
        />
      </ConfirmProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Buka Konfirmasi' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toBeVisible();
    expect(dialog).toHaveAttribute('data-variant', 'primary');
    expect(document.body.style.overflow).toBe('hidden');
    expect(screen.getByRole('button', { name: 'Ya, Simpan' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Ya, Simpan' }));
    await waitFor(() => expect(results).toEqual([true]));
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );
    expect(document.body.style.overflow).toBe('');
  });

  it('auto-focuses Cancel on danger variant and resolves false on Escape or backdrop click', async () => {
    const user = userEvent.setup();
    const results: boolean[] = [];

    render(
      <ConfirmProvider>
        <Harness
          options={{
            title: 'Hapus Akses Permanen?',
            message: 'Tindakan ini segera mencabut sesi pengguna.',
            confirmText: 'Cabut Akses',
            cancelText: 'Batal',
            variant: 'danger',
          }}
          onResult={(r) => results.push(r)}
        />
      </ConfirmProvider>,
    );

    // 1. Escape closes and returns false; danger auto-focuses Batal
    await user.click(screen.getByRole('button', { name: 'Buka Konfirmasi' }));
    await screen.findByRole('alertdialog');
    expect(screen.getByRole('button', { name: 'Batal' })).toHaveFocus();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(results).toEqual([false]));
    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );

    // 2. Backdrop click closes and returns false
    await user.click(screen.getByRole('button', { name: 'Buka Konfirmasi' }));
    await screen.findByRole('alertdialog');
    fireEvent.mouseDown(screen.getByTestId('confirm-dialog-backdrop'));
    await waitFor(() => expect(results).toEqual([false, false]));
  });

  it('processes queued confirm dialogs sequentially without losing promises', async () => {
    const user = userEvent.setup();
    const results: boolean[] = [];

    render(
      <ConfirmProvider>
        <Harness
          options={{
            title: 'Konfirmasi Pertama',
            message: 'Langkah 1',
            confirmText: 'Lanjut 1',
            variant: 'warning',
          }}
          secondOptions={{
            title: 'Konfirmasi Kedua',
            message: 'Langkah 2',
            confirmText: 'Lanjut 2',
            variant: 'info',
          }}
          onResult={(r) => results.push(r)}
        />
      </ConfirmProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Buka Antrean' }));
    expect(await screen.findByText('Konfirmasi Pertama')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Lanjut 1' }));

    expect(await screen.findByText('Konfirmasi Kedua')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Batal' }));

    await waitFor(() => expect(results).toEqual([true, false]));
  });
});
