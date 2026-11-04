CREATE TABLE `leed_material_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`materialId` int NOT NULL,
	`certificationId` int NOT NULL,
	`actorId` int NOT NULL,
	`actorName` varchar(255),
	`occurredAt` bigint NOT NULL,
	`eventType` enum('created','updated','document_uploaded','analysis_started','analysis_completed','analysis_failed','human_reviewed') NOT NULL,
	`snapshotJson` mediumtext NOT NULL,
	CONSTRAINT `leed_material_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `leed_materials` ADD `metadataJson` text;--> statement-breakpoint
CREATE INDEX `leed_material_events_material_time_idx` ON `leed_material_events` (`materialId`,`occurredAt`,`id`);--> statement-breakpoint
CREATE INDEX `leed_material_events_certification_idx` ON `leed_material_events` (`certificationId`);