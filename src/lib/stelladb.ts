/** 生成 stelladb 详情链接 */
export function stelladbUrl(goods: { id: number, kind: string }): string {
  const section = goods.kind === 'disc' ? 'disc' : 'trekker'
  return `https://stelladb.pages.dev/${section}/${goods.id}`
}
