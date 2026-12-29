import type { MysqlHelpersObject } from '#shared/mysql/mysql_helpers_object.ts'

export type WithMysql = <Result>(fn: (mysql: MysqlHelpersObject) => Promise<Result>) => Promise<Result>
