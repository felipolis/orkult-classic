export type ListenAddress = { host: string; port: number };

/** Where to listen, from a setting such as "127.0.0.1:4719" or "0.0.0.0:4719". */
export function readListenAddress(setting: string): ListenAddress {
  const [, host, port] = /^(.+):(\d{1,5})$/.exec(process.env[setting] ?? '') ?? [];
  if (!host || Number(port) > 65_535) {
    throw new Error(`${setting} is missing or wrong: a host and a port, such as "0.0.0.0:4719"`);
  }
  return { host, port: Number(port) };
}
