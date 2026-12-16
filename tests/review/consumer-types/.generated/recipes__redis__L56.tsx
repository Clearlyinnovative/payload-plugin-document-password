type RedisLike = {
  incr(key: string): Promise<number>
  pexpire(key: string, ms: number): Promise<unknown>
  pttl(key: string): Promise<number>
  del(key: string): Promise<unknown>
}
// recipes/redis.md:56
export {}
