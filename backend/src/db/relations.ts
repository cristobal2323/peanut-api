import { relations } from 'drizzle-orm';
import {
  breed,
  color,
  deviceToken,
  dog,
  identificationResult,
  location,
  lostReport,
  media,
  nosePrint,
  notification,
  notificationSettings,
  scanEvent,
  sighting,
  user,
} from './schema';

// Relaciones que usa la API. Los nombres son los mismos que tenía el esquema de Prisma
// (owner, lastSeenLocation, candidateDog, ...) porque forman parte de las respuestas JSON.

export const userRelations = relations(user, ({ many, one }) => ({
  dogs: many(dog),
  lostReports: many(lostReport),
  sightings: many(sighting),
  notifications: many(notification),
  deviceTokens: many(deviceToken),
  notificationSettings: one(notificationSettings),
}));

export const breedRelations = relations(breed, ({ many }) => ({ dogs: many(dog) }));
export const colorRelations = relations(color, ({ many }) => ({ dogs: many(dog) }));

export const dogRelations = relations(dog, ({ one, many }) => ({
  owner: one(user, { fields: [dog.ownerId], references: [user.id] }),
  breed: one(breed, { fields: [dog.breedId], references: [breed.id] }),
  color: one(color, { fields: [dog.colorId], references: [color.id] }),
  nosePrints: many(nosePrint),
  lostReports: many(lostReport),
  sightings: many(sighting),
}));

export const nosePrintRelations = relations(nosePrint, ({ one }) => ({
  dog: one(dog, { fields: [nosePrint.dogId], references: [dog.id] }),
}));

export const lostReportRelations = relations(lostReport, ({ one, many }) => ({
  dog: one(dog, { fields: [lostReport.dogId], references: [dog.id] }),
  owner: one(user, { fields: [lostReport.ownerId], references: [user.id] }),
  lastSeenLocation: one(location, {
    fields: [lostReport.lastSeenLocationId],
    references: [location.id],
  }),
  sightings: many(sighting),
}));

export const sightingRelations = relations(sighting, ({ one }) => ({
  dog: one(dog, { fields: [sighting.dogId], references: [dog.id] }),
  lostReport: one(lostReport, { fields: [sighting.lostReportId], references: [lostReport.id] }),
  user: one(user, { fields: [sighting.userId], references: [user.id] }),
  location: one(location, { fields: [sighting.locationId], references: [location.id] }),
  image: one(media, { fields: [sighting.imageId], references: [media.id] }),
}));

export const scanEventRelations = relations(scanEvent, ({ one, many }) => ({
  user: one(user, { fields: [scanEvent.userId], references: [user.id] }),
  dog: one(dog, { fields: [scanEvent.dogId], references: [dog.id] }),
  image: one(media, { fields: [scanEvent.imageId], references: [media.id] }),
  location: one(location, { fields: [scanEvent.locationId], references: [location.id] }),
  results: many(identificationResult),
}));

export const identificationResultRelations = relations(identificationResult, ({ one }) => ({
  scanEvent: one(scanEvent, {
    fields: [identificationResult.scanEventId],
    references: [scanEvent.id],
  }),
  candidateDog: one(dog, {
    fields: [identificationResult.candidateDogId],
    references: [dog.id],
  }),
}));

export const notificationRelations = relations(notification, ({ one }) => ({
  user: one(user, { fields: [notification.userId], references: [user.id] }),
}));

export const notificationSettingsRelations = relations(notificationSettings, ({ one }) => ({
  user: one(user, { fields: [notificationSettings.userId], references: [user.id] }),
}));

export const deviceTokenRelations = relations(deviceToken, ({ one }) => ({
  user: one(user, { fields: [deviceToken.userId], references: [user.id] }),
}));
