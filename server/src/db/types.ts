/** node:sqlite 可接受绑定参数的值类型（含 null；避免 undefined） */
export type SqlParam = string | number | null;
export type SqlParams = SqlParam[];
