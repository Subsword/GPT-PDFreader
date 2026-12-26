import {sqliteTable, text, integer, index, primaryKey} from 'drizzle-orm/sqlite-core'

export const notes = sqliteTable('notes', {
  owner:text().notNull(), id:text().notNull(), subject:text().notNull(), book:text().notNull(),
  topic:text().notNull(), title:text().notNull(), tags:text().notNull(), pinned:integer().notNull().default(0),
  created:integer().notNull(), updated:integer().notNull(), deleted:integer(),
  version:integer().notNull().default(1), mutation:text().notNull()
}, t=>[primaryKey({columns:[t.owner,t.id]}), index('by_reader').on(t.owner,t.book,t.deleted,t.pinned,t.updated)])

export const turns = sqliteTable('turns',{
  owner:text().notNull(), note:text().notNull(), request:text().notNull(), sequence:integer().notNull(),
  question_id:text().notNull(), question:text().notNull(), answer:text().notNull(), page:integer().notNull(),
  source:text().notNull(), created:integer().notNull()
},t=>[primaryKey({columns:[t.owner,t.request]}),index('by_note').on(t.owner,t.note,t.sequence),
  index('by_question').on(t.owner,t.question_id)])
