import {sqliteTable, text, integer, index, primaryKey} from 'drizzle-orm/sqlite-core'

export const notes = sqliteTable('notes', {
  owner:text().notNull(), id:text().notNull(), subject:text().notNull(), book:text().notNull(),
  topic:text().notNull(), title:text().notNull(), tags:text().notNull(), pinned:integer().notNull().default(0),
  created:integer().notNull(), updated:integer().notNull(), deleted:integer(),
  version:integer().notNull().default(1), mutation:text().notNull(),
  study:text().notNull().default('{}'), organized:integer().notNull().default(0), folders:text().notNull().default('[]'), manual:text().notNull().default('[]')
}, t=>[primaryKey({columns:[t.owner,t.id]}), index('by_reader').on(t.owner,t.book,t.deleted,t.pinned,t.updated)])

export const turns = sqliteTable('turns',{
  owner:text().notNull(), note:text().notNull(), request:text().notNull(), sequence:integer().notNull(),
  question_id:text().notNull(), question:text().notNull(), answer:text().notNull(), page:integer().notNull(),
  source:text().notNull(), created:integer().notNull()
},t=>[primaryKey({columns:[t.owner,t.request]}),index('by_note').on(t.owner,t.note,t.sequence),
  index('by_question').on(t.owner,t.question_id)])

export const categories=sqliteTable('categories',{
 owner:text().notNull(), name:text().notNull(), created:integer().notNull()
},t=>[primaryKey({columns:[t.owner,t.name]})])
export const library=sqliteTable('library',{
 owner:text().notNull(), id:text().notNull(), subject:text().notNull(), title:text().notNull(),
 fingerprint:text().notNull(), pages:integer().notNull(), parts:integer().notNull(), bytes:integer().notNull(),
 progress:integer().notNull().default(0), created:integer().notNull(), completed:integer()
},t=>[primaryKey({columns:[t.owner,t.id]}),index('shelf_by_user').on(t.owner,t.completed)])

export const shelfTrash=sqliteTable('shelf_trash',{
 owner:text().notNull(), kind:text().notNull(), target:text().notNull(), deleted:integer().notNull()
},t=>[primaryKey({columns:[t.owner,t.kind,t.target]})])

export const topics=sqliteTable('topics',{
 owner:text().notNull(), id:text().notNull(), parent:text().notNull(), name:text().notNull(),
 locked:integer().notNull().default(0), revision:integer().notNull()
},t=>[primaryKey({columns:[t.owner,t.id]})])

export const organizeJobs=sqliteTable('organize_jobs',{
 owner:text().notNull(), job:text().notNull(), created:integer().notNull(),
 config:text().notNull(), revision:integer().notNull(), state:text().notNull()
},t=>[primaryKey({columns:[t.owner,t.job]})])
export const organizeItems=sqliteTable('organize_items',{
 owner:text().notNull(), job:text().notNull(), note:text().notNull(), version:integer().notNull(),
 ordinal:integer().notNull(), batch:text(), draft:text(), state:text().notNull(), prior:text(), applied:integer()
},t=>[primaryKey({columns:[t.owner,t.job,t.note]}),index('by_job').on(t.owner,t.job,t.state,t.ordinal)])

export const prefs=sqliteTable('reader_prefs',{
 owner:text().notNull(), key:text().notNull(), value:text().notNull(), revision:integer().notNull()
},t=>[primaryKey({columns:[t.owner,t.key]})])

export const receipts=sqliteTable('edit_receipts',{
 owner:text().notNull(),request:text().notNull(),created:integer().notNull(),
 prior:text().notNull(),result:text().notNull(),undo:text().notNull().default('')
},t=>[primaryKey({columns:[t.owner,t.request]})])
