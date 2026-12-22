export function readNext(value: unknown): string {
  if (typeof value !== "string") return "/dashboard";
  if (!/^\/[a-zA-Z0-9/_-]*$/.test(value)) return "/dashboard";
  return value || "/dashboard";
}
