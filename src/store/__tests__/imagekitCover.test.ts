import { afterEach, describe, expect, it, vi } from 'vitest';
import { SupabaseSyncAdapter } from '@/sync/SupabaseSyncAdapter';

describe('ImageKit cover upload adapter', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('uploads JPEG cover via ImageKit multipart POST and returns CDN URL', async () => {
    const adapter = new SupabaseSyncAdapter();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          url: 'https://ik.imagekit.io/wrjdkmwt0f/trip-covers/v1/t1/abc.jpg',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    const returnedUrl = await adapter.uploadCoverFile(
      'https://upload.imagekit.io/api/v1/files/upload',
      blob,
      'image/jpeg',
      {
        publicKey: 'public_test_key',
        token: 'tok-123',
        expire: 1798010999,
        signature: 'sig-abc',
        fileName: 'abc.jpg',
        folder: '/trip-covers/v1/t1',
      },
    );

    expect(returnedUrl).toBe('https://ik.imagekit.io/wrjdkmwt0f/trip-covers/v1/t1/abc.jpg');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(url).toBe('https://upload.imagekit.io/api/v1/files/upload');
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeInstanceOf(FormData);

    const formData = init?.body as FormData;
    expect(formData.get('publicKey')).toBe('public_test_key');
    expect(formData.get('token')).toBe('tok-123');
    expect(formData.get('expire')).toBe('1798010999');
    expect(formData.get('signature')).toBe('sig-abc');
    expect(formData.get('fileName')).toBe('abc.jpg');
    expect(formData.get('folder')).toBe('/trip-covers/v1/t1');
    expect(formData.get('useUniqueFileName')).toBe('false');
  });

  it('throws on failed ImageKit upload response', async () => {
    const adapter = new SupabaseSyncAdapter();
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ message: 'Invalid signature' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' });
    await expect(
      adapter.uploadCoverFile(
        'https://upload.imagekit.io/api/v1/files/upload',
        blob,
        'image/jpeg',
        {
          publicKey: 'public_test_key',
          token: 'tok-123',
          expire: 1798010999,
          signature: 'bad-sig',
          fileName: 'abc.jpg',
          folder: '/trip-covers/v1/t1',
        },
      ),
    ).rejects.toThrow('Invalid signature');
  });
});
