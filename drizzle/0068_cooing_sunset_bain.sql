CREATE TABLE `leed_certifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`name` varchar(255) NOT NULL,
	`leedSystem` varchar(120) NOT NULL,
	`targetLevel` enum('certified','silver','gold','platinum') NOT NULL DEFAULT 'platinum',
	`status` enum('planning','active','submitted','certified','archived') NOT NULL DEFAULT 'planning',
	`sourceFilename` varchar(255),
	`sourceFileKey` varchar(500),
	`sourceHash` varchar(64),
	`sourceSummaryJson` text,
	`createdBy` int NOT NULL,
	`createdByName` varchar(255),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `leed_certifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `leed_credits` (
	`id` int AUTO_INCREMENT NOT NULL,
	`certificationId` int NOT NULL,
	`sourceRow` int,
	`category` varchar(120) NOT NULL,
	`creditType` enum('project_information','prerequisite','credit') NOT NULL DEFAULT 'credit',
	`title` varchar(500) NOT NULL,
	`stage` varchar(100),
	`creditManager` varchar(255),
	`responsibleParty` varchar(255),
	`aim` text,
	`availablePoints` int NOT NULL DEFAULT 0,
	`availablePointsLabel` varchar(80),
	`baseScenarioPoints` varchar(30),
	`goldScenarioPoints` varchar(30),
	`platinumScenarioPoints` varchar(30),
	`requirements` text,
	`deliveryStatus` varchar(80),
	`strategy` text,
	`itemCode` varchar(100),
	`deliverables` text,
	`sourceEvidenceUrl` text,
	`evidenceStatus` varchar(120),
	`deliveryDate` varchar(120),
	`deliveryResponsible` varchar(255),
	`projectComments` text,
	`selectedForTarget` boolean NOT NULL DEFAULT false,
	`technicalStatus` enum('not_assessed','evidence_pending','under_review','conform','non_conform','not_applicable') NOT NULL DEFAULT 'not_assessed',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `leed_credits_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `leed_material_documents` (
	`id` int AUTO_INCREMENT NOT NULL,
	`materialId` int NOT NULL,
	`documentType` enum('datasheet','epd','hpd','sds','declaration','test_report','other') NOT NULL DEFAULT 'other',
	`fileKey` varchar(500) NOT NULL,
	`filename` varchar(255) NOT NULL,
	`mimeType` varchar(100) NOT NULL,
	`fileSize` int NOT NULL,
	`analysisStatus` enum('not_requested','queued','completed','failed') NOT NULL DEFAULT 'not_requested',
	`analysisJson` text,
	`analysedAt` timestamp,
	`uploadedBy` int NOT NULL,
	`uploadedByName` varchar(255),
	`uploadedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `leed_material_documents_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `leed_materials` (
	`id` int AUTO_INCREMENT NOT NULL,
	`certificationId` int NOT NULL,
	`buildingArea` varchar(120) NOT NULL,
	`elementName` varchar(255) NOT NULL,
	`materialFamily` varchar(255),
	`productName` varchar(500),
	`manufacturer` varchar(255),
	`supplier` varchar(255),
	`creditIdsJson` text NOT NULL,
	`requirementsSnapshot` text,
	`technicalStatus` enum('not_assessed','evidence_pending','under_review','conform','non_conform','not_applicable') NOT NULL DEFAULT 'not_assessed',
	`assessorConclusion` text,
	`assessorConfidence` int,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `leed_materials_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `leed_certifications_project_status_idx` ON `leed_certifications` (`projectId`,`status`);--> statement-breakpoint
CREATE INDEX `leed_certifications_project_system_idx` ON `leed_certifications` (`projectId`,`leedSystem`);--> statement-breakpoint
CREATE INDEX `leed_credits_certification_category_idx` ON `leed_credits` (`certificationId`,`category`);--> statement-breakpoint
CREATE INDEX `leed_credits_certification_item_idx` ON `leed_credits` (`certificationId`,`itemCode`);--> statement-breakpoint
CREATE INDEX `leed_material_documents_material_idx` ON `leed_material_documents` (`materialId`);--> statement-breakpoint
CREATE INDEX `leed_material_documents_file_key_idx` ON `leed_material_documents` (`fileKey`);--> statement-breakpoint
CREATE INDEX `leed_materials_certification_area_idx` ON `leed_materials` (`certificationId`,`buildingArea`);--> statement-breakpoint
CREATE INDEX `leed_materials_certification_status_idx` ON `leed_materials` (`certificationId`,`technicalStatus`);
