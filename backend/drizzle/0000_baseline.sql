-- Esquema base de Trufa ID.
--
-- Equivale a las migraciones que antes aplicaba Prisma (prisma/migrations, hasta
-- 20261211150000_nose_prints_pgvector). En una base que ya las tiene, este archivo no hace nada:
-- solo queda registrado como aplicado. En una base vacía crea todo el esquema.
CREATE EXTENSION IF NOT EXISTS vector;
--> statement-breakpoint
DO $guard$
BEGIN
  IF to_regclass('public."User"') IS NOT NULL THEN
    RAISE NOTICE 'El esquema base ya existe: no se vuelve a crear.';
    RETURN;
  END IF;

  EXECUTE $baseline$
CREATE TYPE "public"."ApiClientType" AS ENUM('MUNICIPALITY', 'VET', 'NGO', 'PARTNER');
CREATE TYPE "public"."DogSex" AS ENUM('MALE', 'FEMALE', 'UNKNOWN');
CREATE TYPE "public"."DogSize" AS ENUM('SMALL', 'MEDIUM', 'LARGE');
CREATE TYPE "public"."ExternalPlatform" AS ENUM('FACEBOOK', 'INSTAGRAM', 'X', 'WEB');
CREATE TYPE "public"."LostReportStatus" AS ENUM('ACTIVE', 'RESOLVED', 'CANCELLED');
CREATE TYPE "public"."MarketplaceItemType" AS ENUM('PRODUCT', 'SERVICE');
CREATE TYPE "public"."NotificationType" AS ENUM('SCAN_MATCH', 'NEW_SIGHTING', 'LOST_REPORT_UPDATED', 'SYSTEM', 'NEARBY_LOST_REPORT');
CREATE TYPE "public"."ParsedAsType" AS ENUM('LOST_REPORT', 'SIGHTING', 'UNKNOWN');
CREATE TYPE "public"."ReactionType" AS ENUM('LIKE', 'HELPING', 'FOLLOWING');
CREATE TYPE "public"."ScanMode" AS ENUM('NOSE', 'APPEARANCE');
CREATE TYPE "public"."ScanStatus" AS ENUM('PENDING', 'MATCHED', 'NO_MATCH');
CREATE TYPE "public"."SightingStatus" AS ENUM('ACTIVE', 'FOUND', 'CLOSED');
CREATE TYPE "public"."SubscriptionStatus" AS ENUM('ACTIVE', 'CANCELLED', 'EXPIRED');
CREATE TYPE "public"."TargetType" AS ENUM('LOST_REPORT', 'SIGHTING');
CREATE TYPE "public"."UserRole" AS ENUM('OWNER', 'RESCUER', 'VET', 'MUNICIPALITY_ADMIN', 'ADMIN');
CREATE TABLE "NoseEmbedding" (
	"id" text PRIMARY KEY NOT NULL,
	"dogId" text NOT NULL,
	"vector" "bytea" NOT NULL,
	"modelVersion" text NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "AppearanceEmbedding" (
	"id" text PRIMARY KEY NOT NULL,
	"dogId" text NOT NULL,
	"vector" "bytea" NOT NULL,
	"modelVersion" text NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "ScanEvent" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text,
	"dogId" text,
	"mode" "ScanMode" NOT NULL,
	"imageId" text NOT NULL,
	"locationId" text,
	"matchScore" double precision,
	"status" "ScanStatus" NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "Media" (
	"id" text PRIMARY KEY NOT NULL,
	"url" text NOT NULL,
	"type" text NOT NULL,
	"source" text NOT NULL,
	"createdByUserId" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "Location" (
	"id" text PRIMARY KEY NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"addressText" text,
	"city" text,
	"country" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "IdentificationResult" (
	"id" text PRIMARY KEY NOT NULL,
	"scanEventId" text NOT NULL,
	"candidateDogId" text NOT NULL,
	"score" double precision NOT NULL,
	"rank" integer NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "User" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"phone" text,
	"role" "UserRole" NOT NULL,
	"passwordHash" text NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL
);

CREATE TABLE "Comment" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"targetType" "TargetType" NOT NULL,
	"targetId" text NOT NULL,
	"text" text NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "Reaction" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"targetType" "TargetType" NOT NULL,
	"targetId" text NOT NULL,
	"type" "ReactionType" NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "Sighting" (
	"id" text PRIMARY KEY NOT NULL,
	"dogId" text,
	"lostReportId" text,
	"userId" text NOT NULL,
	"locationId" text NOT NULL,
	"imageId" text,
	"notes" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"status" "SightingStatus" DEFAULT 'ACTIVE' NOT NULL
);

CREATE TABLE "LostReport" (
	"id" text PRIMARY KEY NOT NULL,
	"dogId" text NOT NULL,
	"ownerId" text NOT NULL,
	"description" text,
	"lastSeenLocationId" text,
	"lastSeenAt" timestamp(3),
	"status" "LostReportStatus" NOT NULL,
	"rewardOffered" double precision,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL
);

CREATE TABLE "Notification" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"type" "NotificationType" NOT NULL,
	"payload" jsonb NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "MarketplaceItem" (
	"id" text PRIMARY KEY NOT NULL,
	"type" "MarketplaceItemType" NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"price" double precision NOT NULL,
	"currency" text NOT NULL,
	"providerId" text NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL
);

CREATE TABLE "SubscriptionPlan" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"priceMonthly" double precision NOT NULL,
	"features" text[],
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "Order" (
	"id" text PRIMARY KEY NOT NULL,
	"buyerId" text NOT NULL,
	"itemId" text NOT NULL,
	"quantity" integer NOT NULL,
	"totalAmount" double precision NOT NULL,
	"currency" text NOT NULL,
	"status" text NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "VetClinic" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"city" text,
	"country" text,
	"ownerUserId" text NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "Municipality" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"country" text NOT NULL,
	"region" text,
	"city" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "NotificationSettings" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"pushEnabled" boolean NOT NULL,
	"emailEnabled" boolean NOT NULL,
	"smsEnabled" boolean NOT NULL,
	"lostAlertsRadiusKm" double precision NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"nearbyEnabled" boolean DEFAULT true NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"matchesEnabled" boolean DEFAULT true NOT NULL,
	"sightingsEnabled" boolean DEFAULT true NOT NULL
);

CREATE TABLE "UserSubscription" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"planId" text NOT NULL,
	"status" "SubscriptionStatus" NOT NULL,
	"startedAt" timestamp(3) NOT NULL,
	"expiresAt" timestamp(3)
);

CREATE TABLE "Owner" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"address" text,
	"city" text,
	"country" text
);

CREATE TABLE "ApiClient" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"type" "ApiClientType" NOT NULL,
	"apiKeyHash" text NOT NULL,
	"municipalityId" text,
	"vetClinicId" text,
	"rateLimitPerMinute" integer NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "WebhookEndpoint" (
	"id" text PRIMARY KEY NOT NULL,
	"apiClientId" text NOT NULL,
	"url" text NOT NULL,
	"eventTypes" text[],
	"active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "ExternalSource" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"platform" "ExternalPlatform" NOT NULL,
	"url" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "ExternalPost" (
	"id" text PRIMARY KEY NOT NULL,
	"externalSourceId" text NOT NULL,
	"externalId" text NOT NULL,
	"rawText" text NOT NULL,
	"rawData" jsonb NOT NULL,
	"imageId" text,
	"detectedLocationId" text,
	"parsedAs" "ParsedAsType" NOT NULL,
	"linkedLostReportId" text,
	"linkedSightingId" text,
	"processedAt" timestamp(3),
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "Color" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"nameEs" text NOT NULL,
	"nameEn" text NOT NULL,
	"hex" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "Dog" (
	"id" text PRIMARY KEY NOT NULL,
	"ownerId" text NOT NULL,
	"name" text NOT NULL,
	"mixedBreed" boolean DEFAULT false NOT NULL,
	"sex" "DogSex" NOT NULL,
	"size" "DogSize" NOT NULL,
	"microchip" text,
	"passportId" text,
	"lostStatus" boolean DEFAULT false NOT NULL,
	"lostSince" timestamp(3),
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"breedId" text,
	"colorId" text,
	"notes" text,
	"photoUrl" text,
	"birthDate" date
);

CREATE TABLE "Breed" (
	"id" text PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"nameEs" text NOT NULL,
	"nameEn" text NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE TABLE "DeviceToken" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"token" text NOT NULL,
	"platform" text NOT NULL,
	"locale" text DEFAULT 'es' NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"latitude" double precision,
	"longitude" double precision
);

CREATE TABLE "NosePrint" (
	"id" text PRIMARY KEY NOT NULL,
	"dogId" text NOT NULL,
	"imageUrl" text NOT NULL,
	"embedding" vector(512) NOT NULL,
	"modelVersion" text NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);

ALTER TABLE "NosePrint" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "NoseEmbedding" ADD CONSTRAINT "NoseEmbedding_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "public"."Dog"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "AppearanceEmbedding" ADD CONSTRAINT "AppearanceEmbedding_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "public"."Dog"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "ScanEvent" ADD CONSTRAINT "ScanEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "ScanEvent" ADD CONSTRAINT "ScanEvent_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "public"."Dog"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "ScanEvent" ADD CONSTRAINT "ScanEvent_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "public"."Media"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "ScanEvent" ADD CONSTRAINT "ScanEvent_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "public"."Location"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "Media" ADD CONSTRAINT "Media_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "IdentificationResult" ADD CONSTRAINT "IdentificationResult_scanEventId_fkey" FOREIGN KEY ("scanEventId") REFERENCES "public"."ScanEvent"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "IdentificationResult" ADD CONSTRAINT "IdentificationResult_candidateDogId_fkey" FOREIGN KEY ("candidateDogId") REFERENCES "public"."Dog"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "Comment" ADD CONSTRAINT "Comment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "Reaction" ADD CONSTRAINT "Reaction_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "Sighting" ADD CONSTRAINT "Sighting_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "public"."Dog"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "Sighting" ADD CONSTRAINT "Sighting_lostReportId_fkey" FOREIGN KEY ("lostReportId") REFERENCES "public"."LostReport"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "Sighting" ADD CONSTRAINT "Sighting_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "Sighting" ADD CONSTRAINT "Sighting_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "public"."Location"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "Sighting" ADD CONSTRAINT "Sighting_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "public"."Media"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "LostReport" ADD CONSTRAINT "LostReport_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "public"."Dog"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "LostReport" ADD CONSTRAINT "LostReport_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "LostReport" ADD CONSTRAINT "LostReport_lastSeenLocationId_fkey" FOREIGN KEY ("lastSeenLocationId") REFERENCES "public"."Location"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "MarketplaceItem" ADD CONSTRAINT "MarketplaceItem_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "Order" ADD CONSTRAINT "Order_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "Order" ADD CONSTRAINT "Order_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "public"."MarketplaceItem"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "VetClinic" ADD CONSTRAINT "VetClinic_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "NotificationSettings" ADD CONSTRAINT "NotificationSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "UserSubscription" ADD CONSTRAINT "UserSubscription_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "UserSubscription" ADD CONSTRAINT "UserSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "public"."SubscriptionPlan"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "Owner" ADD CONSTRAINT "Owner_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "ApiClient" ADD CONSTRAINT "ApiClient_municipalityId_fkey" FOREIGN KEY ("municipalityId") REFERENCES "public"."Municipality"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "ApiClient" ADD CONSTRAINT "ApiClient_vetClinicId_fkey" FOREIGN KEY ("vetClinicId") REFERENCES "public"."VetClinic"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "WebhookEndpoint" ADD CONSTRAINT "WebhookEndpoint_apiClientId_fkey" FOREIGN KEY ("apiClientId") REFERENCES "public"."ApiClient"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "ExternalPost" ADD CONSTRAINT "ExternalPost_externalSourceId_fkey" FOREIGN KEY ("externalSourceId") REFERENCES "public"."ExternalSource"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "ExternalPost" ADD CONSTRAINT "ExternalPost_imageId_fkey" FOREIGN KEY ("imageId") REFERENCES "public"."Media"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "ExternalPost" ADD CONSTRAINT "ExternalPost_detectedLocationId_fkey" FOREIGN KEY ("detectedLocationId") REFERENCES "public"."Location"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "ExternalPost" ADD CONSTRAINT "ExternalPost_linkedLostReportId_fkey" FOREIGN KEY ("linkedLostReportId") REFERENCES "public"."LostReport"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "ExternalPost" ADD CONSTRAINT "ExternalPost_linkedSightingId_fkey" FOREIGN KEY ("linkedSightingId") REFERENCES "public"."Sighting"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "Dog" ADD CONSTRAINT "Dog_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "public"."User"("id") ON DELETE restrict ON UPDATE cascade;
ALTER TABLE "Dog" ADD CONSTRAINT "Dog_breedId_fkey" FOREIGN KEY ("breedId") REFERENCES "public"."Breed"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "Dog" ADD CONSTRAINT "Dog_colorId_fkey" FOREIGN KEY ("colorId") REFERENCES "public"."Color"("id") ON DELETE set null ON UPDATE cascade;
ALTER TABLE "DeviceToken" ADD CONSTRAINT "DeviceToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE cascade ON UPDATE cascade;
ALTER TABLE "NosePrint" ADD CONSTRAINT "NosePrint_dogId_fkey" FOREIGN KEY ("dogId") REFERENCES "public"."Dog"("id") ON DELETE cascade ON UPDATE cascade;
CREATE UNIQUE INDEX "NoseEmbedding_dogId_key" ON "NoseEmbedding" USING btree ("dogId" text_ops);
CREATE UNIQUE INDEX "AppearanceEmbedding_dogId_key" ON "AppearanceEmbedding" USING btree ("dogId" text_ops);
CREATE INDEX "Location_latitude_longitude_idx" ON "Location" USING btree ("latitude" float8_ops,"longitude" float8_ops);
CREATE UNIQUE INDEX "User_email_key" ON "User" USING btree ("email" text_ops);
CREATE UNIQUE INDEX "NotificationSettings_userId_key" ON "NotificationSettings" USING btree ("userId" text_ops);
CREATE UNIQUE INDEX "Owner_userId_key" ON "Owner" USING btree ("userId" text_ops);
CREATE UNIQUE INDEX "Color_slug_key" ON "Color" USING btree ("slug" text_ops);
CREATE UNIQUE INDEX "Breed_slug_key" ON "Breed" USING btree ("slug" text_ops);
CREATE UNIQUE INDEX "DeviceToken_token_key" ON "DeviceToken" USING btree ("token" text_ops);
CREATE INDEX "DeviceToken_userId_idx" ON "DeviceToken" USING btree ("userId" text_ops);
CREATE INDEX "NosePrint_dogId_idx" ON "NosePrint" USING btree ("dogId" text_ops);
CREATE INDEX "NosePrint_modelVersion_idx" ON "NosePrint" USING btree ("modelVersion" text_ops);
  $baseline$;
END
$guard$;
