import { randomUUID } from "crypto"
import { pgTable, uniqueIndex, foreignKey, text, timestamp, doublePrecision, index, integer, jsonb, boolean, date, vector, pgEnum, customType } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

// Esquema de la base de datos. Las tablas y columnas conservan los nombres que creó Prisma
// ("User", "createdAt", ...), así que no hay que renombrar nada en la base existente.

const newId = () => randomUUID()
const now = () => new Date()

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" })

// Punto geográfico (PostGIS) a partir de las columnas latitude/longitude de una tabla.
// No se guarda en una columna: es la expresión de los índices espaciales y la que usan
// las consultas por radio (ver src/db/geo.ts), así que debe escribirse igual en ambos sitios.
export const GEO_POINT_SQL =
	'(extensions.st_setsrid(extensions.st_makepoint("longitude", "latitude"), 4326)::extensions.geography)'

export const apiClientType = pgEnum("ApiClientType", ['MUNICIPALITY', 'VET', 'NGO', 'PARTNER'])
export const dogSex = pgEnum("DogSex", ['MALE', 'FEMALE', 'UNKNOWN'])
export const dogSize = pgEnum("DogSize", ['SMALL', 'MEDIUM', 'LARGE'])
export const externalPlatform = pgEnum("ExternalPlatform", ['FACEBOOK', 'INSTAGRAM', 'X', 'WEB'])
export const lostReportStatus = pgEnum("LostReportStatus", ['ACTIVE', 'RESOLVED', 'CANCELLED'])
export const marketplaceItemType = pgEnum("MarketplaceItemType", ['PRODUCT', 'SERVICE'])
export const notificationType = pgEnum("NotificationType", ['SCAN_MATCH', 'NEW_SIGHTING', 'LOST_REPORT_UPDATED', 'SYSTEM', 'NEARBY_LOST_REPORT'])
export const parsedAsType = pgEnum("ParsedAsType", ['LOST_REPORT', 'SIGHTING', 'UNKNOWN'])
export const reactionType = pgEnum("ReactionType", ['LIKE', 'HELPING', 'FOLLOWING'])
export const scanMode = pgEnum("ScanMode", ['NOSE', 'APPEARANCE'])
export const scanStatus = pgEnum("ScanStatus", ['PENDING', 'MATCHED', 'NO_MATCH'])
export const sightingStatus = pgEnum("SightingStatus", ['ACTIVE', 'FOUND', 'CLOSED'])
export const subscriptionStatus = pgEnum("SubscriptionStatus", ['ACTIVE', 'CANCELLED', 'EXPIRED'])
export const targetType = pgEnum("TargetType", ['LOST_REPORT', 'SIGHTING'])
export const userRole = pgEnum("UserRole", ['OWNER', 'RESCUER', 'VET', 'MUNICIPALITY_ADMIN', 'ADMIN'])


export const noseEmbedding = pgTable("NoseEmbedding", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	dogId: text().notNull(),
	vector: bytea().notNull(),
	modelVersion: text().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	uniqueIndex("NoseEmbedding_dogId_key").using("btree", table.dogId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.dogId],
			foreignColumns: [dog.id],
			name: "NoseEmbedding_dogId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const appearanceEmbedding = pgTable("AppearanceEmbedding", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	dogId: text().notNull(),
	vector: bytea().notNull(),
	modelVersion: text().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	uniqueIndex("AppearanceEmbedding_dogId_key").using("btree", table.dogId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.dogId],
			foreignColumns: [dog.id],
			name: "AppearanceEmbedding_dogId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const scanEvent = pgTable("ScanEvent", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	userId: text(),
	dogId: text(),
	mode: scanMode().notNull(),
	imageId: text().notNull(),
	locationId: text(),
	matchScore: doublePrecision(),
	status: scanStatus().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "ScanEvent_userId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
			columns: [table.dogId],
			foreignColumns: [dog.id],
			name: "ScanEvent_dogId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
			columns: [table.imageId],
			foreignColumns: [media.id],
			name: "ScanEvent_imageId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.locationId],
			foreignColumns: [location.id],
			name: "ScanEvent_locationId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
]);

export const media = pgTable("Media", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	url: text().notNull(),
	type: text().notNull(),
	source: text().notNull(),
	createdByUserId: text(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.createdByUserId],
			foreignColumns: [user.id],
			name: "Media_createdByUserId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
]);

export const location = pgTable("Location", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	latitude: doublePrecision().notNull(),
	longitude: doublePrecision().notNull(),
	addressText: text(),
	city: text(),
	country: text(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("Location_latitude_longitude_idx").using("btree", table.latitude.asc().nullsLast().op("float8_ops"), table.longitude.asc().nullsLast().op("float8_ops")),
	index("Location_geo_idx").using("gist", sql.raw(GEO_POINT_SQL)),
]);

export const identificationResult = pgTable("IdentificationResult", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	scanEventId: text().notNull(),
	candidateDogId: text().notNull(),
	score: doublePrecision().notNull(),
	rank: integer().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.scanEventId],
			foreignColumns: [scanEvent.id],
			name: "IdentificationResult_scanEventId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.candidateDogId],
			foreignColumns: [dog.id],
			name: "IdentificationResult_candidateDogId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const user = pgTable("User", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	name: text().notNull(),
	email: text().notNull(),
	phone: text(),
	role: userRole().notNull(),
	passwordHash: text().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'date' }).notNull().$defaultFn(now).$onUpdateFn(now),
}, (table) => [
	uniqueIndex("User_email_key").using("btree", table.email.asc().nullsLast().op("text_ops")),
]);

export const comment = pgTable("Comment", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	userId: text().notNull(),
	targetType: targetType().notNull(),
	targetId: text().notNull(),
	text: text().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "Comment_userId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const reaction = pgTable("Reaction", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	userId: text().notNull(),
	targetType: targetType().notNull(),
	targetId: text().notNull(),
	type: reactionType().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "Reaction_userId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const sighting = pgTable("Sighting", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	dogId: text(),
	lostReportId: text(),
	userId: text().notNull(),
	locationId: text().notNull(),
	imageId: text(),
	notes: text(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	status: sightingStatus().default('ACTIVE').notNull(),
}, (table) => [
	foreignKey({
			columns: [table.dogId],
			foreignColumns: [dog.id],
			name: "Sighting_dogId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
			columns: [table.lostReportId],
			foreignColumns: [lostReport.id],
			name: "Sighting_lostReportId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "Sighting_userId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.locationId],
			foreignColumns: [location.id],
			name: "Sighting_locationId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.imageId],
			foreignColumns: [media.id],
			name: "Sighting_imageId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
]);

export const lostReport = pgTable("LostReport", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	dogId: text().notNull(),
	ownerId: text().notNull(),
	description: text(),
	lastSeenLocationId: text(),
	lastSeenAt: timestamp({ precision: 3, mode: 'date' }),
	status: lostReportStatus().notNull(),
	rewardOffered: doublePrecision(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'date' }).notNull().$defaultFn(now).$onUpdateFn(now),
}, (table) => [
	foreignKey({
			columns: [table.dogId],
			foreignColumns: [dog.id],
			name: "LostReport_dogId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.ownerId],
			foreignColumns: [user.id],
			name: "LostReport_ownerId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.lastSeenLocationId],
			foreignColumns: [location.id],
			name: "LostReport_lastSeenLocationId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
]);

export const notification = pgTable("Notification", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	userId: text().notNull(),
	type: notificationType().notNull(),
	payload: jsonb().notNull(),
	read: boolean().default(false).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "Notification_userId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const marketplaceItem = pgTable("MarketplaceItem", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	type: marketplaceItemType().notNull(),
	title: text().notNull(),
	description: text(),
	price: doublePrecision().notNull(),
	currency: text().notNull(),
	providerId: text().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'date' }).notNull().$defaultFn(now).$onUpdateFn(now),
}, (table) => [
	foreignKey({
			columns: [table.providerId],
			foreignColumns: [user.id],
			name: "MarketplaceItem_providerId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const subscriptionPlan = pgTable("SubscriptionPlan", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	name: text().notNull(),
	priceMonthly: doublePrecision().notNull(),
	features: text().array(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const order = pgTable("Order", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	buyerId: text().notNull(),
	itemId: text().notNull(),
	quantity: integer().notNull(),
	totalAmount: doublePrecision().notNull(),
	currency: text().notNull(),
	status: text().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.buyerId],
			foreignColumns: [user.id],
			name: "Order_buyerId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.itemId],
			foreignColumns: [marketplaceItem.id],
			name: "Order_itemId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const vetClinic = pgTable("VetClinic", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	name: text().notNull(),
	address: text(),
	city: text(),
	country: text(),
	ownerUserId: text().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.ownerUserId],
			foreignColumns: [user.id],
			name: "VetClinic_ownerUserId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const municipality = pgTable("Municipality", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	name: text().notNull(),
	country: text().notNull(),
	region: text(),
	city: text(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const notificationSettings = pgTable("NotificationSettings", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	userId: text().notNull(),
	pushEnabled: boolean().notNull(),
	emailEnabled: boolean().notNull(),
	smsEnabled: boolean().notNull(),
	lostAlertsRadiusKm: doublePrecision().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'date' }).notNull().$defaultFn(now).$onUpdateFn(now),
	nearbyEnabled: boolean().default(true).notNull(),
	latitude: doublePrecision(),
	longitude: doublePrecision(),
	matchesEnabled: boolean().default(true).notNull(),
	sightingsEnabled: boolean().default(true).notNull(),
}, (table) => [
	uniqueIndex("NotificationSettings_userId_key").using("btree", table.userId.asc().nullsLast().op("text_ops")),
	index("NotificationSettings_geo_idx").using("gist", sql.raw(GEO_POINT_SQL)).where(sql`"latitude" IS NOT NULL AND "longitude" IS NOT NULL`),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "NotificationSettings_userId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const userSubscription = pgTable("UserSubscription", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	userId: text().notNull(),
	planId: text().notNull(),
	status: subscriptionStatus().notNull(),
	startedAt: timestamp({ precision: 3, mode: 'date' }).notNull(),
	expiresAt: timestamp({ precision: 3, mode: 'date' }),
}, (table) => [
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "UserSubscription_userId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.planId],
			foreignColumns: [subscriptionPlan.id],
			name: "UserSubscription_planId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const owner = pgTable("Owner", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	userId: text().notNull(),
	address: text(),
	city: text(),
	country: text(),
}, (table) => [
	uniqueIndex("Owner_userId_key").using("btree", table.userId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "Owner_userId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const apiClient = pgTable("ApiClient", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	name: text().notNull(),
	type: apiClientType().notNull(),
	apiKeyHash: text().notNull(),
	municipalityId: text(),
	vetClinicId: text(),
	rateLimitPerMinute: integer().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.municipalityId],
			foreignColumns: [municipality.id],
			name: "ApiClient_municipalityId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
			columns: [table.vetClinicId],
			foreignColumns: [vetClinic.id],
			name: "ApiClient_vetClinicId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
]);

export const webhookEndpoint = pgTable("WebhookEndpoint", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	apiClientId: text().notNull(),
	url: text().notNull(),
	eventTypes: text().array(),
	active: boolean().default(true).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.apiClientId],
			foreignColumns: [apiClient.id],
			name: "WebhookEndpoint_apiClientId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
]);

export const externalSource = pgTable("ExternalSource", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	name: text().notNull(),
	platform: externalPlatform().notNull(),
	url: text().notNull(),
	active: boolean().default(true).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const externalPost = pgTable("ExternalPost", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	externalSourceId: text().notNull(),
	externalId: text().notNull(),
	rawText: text().notNull(),
	rawData: jsonb().notNull(),
	imageId: text(),
	detectedLocationId: text(),
	parsedAs: parsedAsType().notNull(),
	linkedLostReportId: text(),
	linkedSightingId: text(),
	processedAt: timestamp({ precision: 3, mode: 'date' }),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	foreignKey({
			columns: [table.externalSourceId],
			foreignColumns: [externalSource.id],
			name: "ExternalPost_externalSourceId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.imageId],
			foreignColumns: [media.id],
			name: "ExternalPost_imageId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
			columns: [table.detectedLocationId],
			foreignColumns: [location.id],
			name: "ExternalPost_detectedLocationId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
			columns: [table.linkedLostReportId],
			foreignColumns: [lostReport.id],
			name: "ExternalPost_linkedLostReportId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
			columns: [table.linkedSightingId],
			foreignColumns: [sighting.id],
			name: "ExternalPost_linkedSightingId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
]);

export const color = pgTable("Color", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	slug: text().notNull(),
	nameEs: text().notNull(),
	nameEn: text().notNull(),
	hex: text(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	uniqueIndex("Color_slug_key").using("btree", table.slug.asc().nullsLast().op("text_ops")),
]);

export const dog = pgTable("Dog", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	ownerId: text().notNull(),
	name: text().notNull(),
	mixedBreed: boolean().default(false).notNull(),
	sex: dogSex().notNull(),
	size: dogSize().notNull(),
	microchip: text(),
	passportId: text(),
	lostStatus: boolean().default(false).notNull(),
	lostSince: timestamp({ precision: 3, mode: 'date' }),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'date' }).notNull().$defaultFn(now).$onUpdateFn(now),
	breedId: text(),
	colorId: text(),
	notes: text(),
	photoUrl: text(),
	birthDate: date({ mode: 'date' }),
}, (table) => [
	foreignKey({
			columns: [table.ownerId],
			foreignColumns: [user.id],
			name: "Dog_ownerId_fkey"
		}).onUpdate("cascade").onDelete("restrict"),
	foreignKey({
			columns: [table.breedId],
			foreignColumns: [breed.id],
			name: "Dog_breedId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
	foreignKey({
			columns: [table.colorId],
			foreignColumns: [color.id],
			name: "Dog_colorId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
]);

export const breed = pgTable("Breed", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	slug: text().notNull(),
	nameEs: text().notNull(),
	nameEn: text().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	uniqueIndex("Breed_slug_key").using("btree", table.slug.asc().nullsLast().op("text_ops")),
]);

export const deviceToken = pgTable("DeviceToken", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	userId: text().notNull(),
	token: text().notNull(),
	platform: text().notNull(),
	locale: text().default('es').notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'date' }).notNull().$defaultFn(now).$onUpdateFn(now),
	latitude: doublePrecision(),
	longitude: doublePrecision(),
}, (table) => [
	uniqueIndex("DeviceToken_token_key").using("btree", table.token.asc().nullsLast().op("text_ops")),
	index("DeviceToken_userId_idx").using("btree", table.userId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [user.id],
			name: "DeviceToken_userId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const nosePrint = pgTable("NosePrint", {
	id: text().primaryKey().notNull().$defaultFn(newId),
	dogId: text().notNull(),
	imageUrl: text().notNull(),
	embedding: vector({ dimensions: 512 }).notNull(),
	modelVersion: text().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'date' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("NosePrint_dogId_idx").using("btree", table.dogId.asc().nullsLast().op("text_ops")),
	index("NosePrint_modelVersion_idx").using("btree", table.modelVersion.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.dogId],
			foreignColumns: [dog.id],
			name: "NosePrint_dogId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]).enableRLS();
