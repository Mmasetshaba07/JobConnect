import { pgTable, text, uuid, timestamp, boolean, integer, uniqueIndex, index } from "drizzle-orm/pg-core";

export const callingMembers = pgTable("calling_members", {
  id: uuid("id").primaryKey().defaultRandom(),
  contactKey: text("contact_key").notNull().unique(),
  name: text("name").notNull(),
  username: text("username").notNull(),
  usernameKey: text("username_key").notNull().unique(),
  phoneNumber: text("phone_number"),
  passwordHash: text("password_hash").notNull(),
  passwordSalt: text("password_salt").notNull(),
  deactivated: boolean("deactivated").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
});

export const memberEmailVerifications = pgTable("member_email_verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull(),
  purpose: text("purpose").notNull(),
  codeHash: text("code_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  attempts: integer("attempts").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  name: text("name"),
  username: text("username"),
  phoneNumber: text("phone_number"),
  passwordHash: text("password_hash"),
  passwordSalt: text("password_salt"),
}, table => [
  uniqueIndex("member_email_verifications_email_purpose_unique").on(table.email, table.purpose),
  index("member_email_verifications_expires_idx").on(table.expiresAt),
]);

export const deletedMemberRecords = pgTable("deleted_member_records", {
  id: uuid("id").primaryKey().defaultRandom(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [index("deleted_member_records_deleted_at_idx").on(table.deletedAt)]);

export const memberSessions = pgTable("member_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  memberId: uuid("member_id").notNull().references(() => callingMembers.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const communityPosts = pgTable("community_posts", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").notNull().references(() => callingMembers.id, { onDelete: "cascade" }),
  clientId: text("client_id").notNull(),
  body: text("body").notNull(),
  isJob: boolean("is_job").notNull().default(true),
  available: boolean("available").notNull().default(true),
  likes: integer("likes").notNull().default(0),
  comments: integer("comments").notNull().default(0),
  shares: integer("shares").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, table => [uniqueIndex("community_posts_owner_client_unique").on(table.ownerId, table.clientId)]);

export const postReports = pgTable("post_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  postId: uuid("post_id").references(() => communityPosts.id, { onDelete: "set null" }),
  reporterId: uuid("reporter_id").references(() => callingMembers.id, { onDelete: "set null" }),
  postBody: text("post_body").notNull(),
  postAuthor: text("post_author").notNull(),
  reporterUsername: text("reporter_username").notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
}, table => [index("post_reports_status_created_idx").on(table.status, table.createdAt)]);
