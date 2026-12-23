export function lanUrls(port: number): string[];
export class LanRooms {
  constructor(port: () => number);
  info(): { name: string; urls: string[]; rooms: { code: string; name: string; critter: string; open: boolean }[] };
  attach(http: { on(event: string, fn: (...args: any[]) => void): unknown }): this;
}
