import { sql } from "drizzle-orm";
import { check, doublePrecision, index, pgSchema, pgTable, serial, text, timestamp, uniqueIndex, uuid, integer } from "drizzle-orm/pg-core";

const authSchema = pgSchema("auth");
const authUsers = authSchema.table("users", {
  id: uuid("id").primaryKey(),
});

export const profiles = pgTable("profiles", {
  id: uuid("id").primaryKey().references(() => authUsers.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull().default(""),
  avatarUrl: text("avatar_url"),
  preferredLanguage: text("preferred_language").notNull().default("en"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [check("profiles_language_valid", sql`${table.preferredLanguage} in ('en', 'nb')`)]);

export const diningGroups = pgTable("dining_groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description"),
  createdBy: uuid("created_by").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [check("dining_groups_name_length", sql`length(btrim(${table.name})) between 1 and 60`)]);

export const groupMembers = pgTable("group_members", {
  id: serial("id").primaryKey(),
  groupId: uuid("group_id").notNull().references(() => diningGroups.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  role: text("role").notNull().default("member"),
  joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check("group_members_role_valid", sql`${table.role} in ('owner', 'member')`),
  uniqueIndex("group_members_group_user_unique").on(table.groupId, table.userId),
]);

export const restaurants = pgTable("restaurants", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerId: uuid("owner_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  groupId: uuid("group_id").references(() => diningGroups.id, { onDelete: "cascade" }),
  externalPlaceId: text("external_place_id"),
  name: text("name").notNull(),
  cuisine: text("cuisine").notNull().default(""),
  address: text("address").notNull().default(""),
  neighborhood: text("neighborhood").notNull().default(""),
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("want_to_try"),
  imageUrl: text("image_url"),
  imageAttribution: text("image_attribution"),
  imageLicense: text("image_license"),
  imageLicenseUrl: text("image_license_url"),
  imageSourceUrl: text("image_source_url"),
  websiteUrl: text("website_url"),
  mapUrl: text("map_url"),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check("restaurants_name_length", sql`length(btrim(${table.name})) between 1 and 160`),
  check("restaurants_status_valid", sql`${table.status} in ('want_to_try', 'visited')`),
  index("restaurants_owner_id_idx").on(table.ownerId),
  index("restaurants_group_id_idx").on(table.groupId),
]);

export const restaurantRatings = pgTable("restaurant_ratings", {
  id: uuid("id").primaryKey().defaultRandom(),
  restaurantId: uuid("restaurant_id").notNull().references(() => restaurants.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  score: integer("score").notNull(),
  comment: text("comment"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (table) => [
  check("ratings_score_range", sql`${table.score} between 1 and 6`),
  uniqueIndex("ratings_restaurant_user_unique").on(table.restaurantId, table.userId),
]);

export const groupInvitations = pgTable("group_invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  groupId: uuid("group_id").notNull().references(() => diningGroups.id, { onDelete: "cascade" }),
  invitedEmail: text("invited_email").notNull(),
  invitationToken: uuid("invitation_token").notNull().unique(),
  invitedBy: uuid("invited_by").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).default(sql`now() + interval '7 days'`).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
}, (table) => [
  check("group_invitations_email_normalized", sql`${table.invitedEmail} = lower(btrim(${table.invitedEmail}))`),
  index("group_invitations_email_idx").on(table.invitedEmail),
]);
