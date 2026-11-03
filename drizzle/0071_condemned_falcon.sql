CREATE TABLE `standards_assessments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`standardId` varchar(80) NOT NULL,
	`requirementId` varchar(120) NOT NULL,
	`status` enum('not_started','in_progress','under_review','verified','not_applicable') NOT NULL DEFAULT 'not_started',
	`checkedEvidenceJson` text,
	`evidenceIdsJson` text,
	`notes` text,
	`gap` text,
	`responsible` varchar(255),
	`dueAt` bigint,
	`justification` text,
	`reviewedBy` int,
	`reviewedAt` bigint,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `standards_assessments_id` PRIMARY KEY(`id`),
	CONSTRAINT `standards_assessments_project_requirement_uq` UNIQUE(`projectId`,`standardId`,`requirementId`)
);
--> statement-breakpoint
CREATE TABLE `standards_evidence` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`title` varchar(255) NOT NULL,
	`familyKey` enum('context','leadership','risk','objectives','competence','communication','document-control','operational-control','procurement','monitoring','audit','management-review','improvement','compliance','emergency','technical-design','inventory') NOT NULL,
	`sourceUrl` text NOT NULL,
	`sourceSystem` varchar(120) NOT NULL,
	`version` varchar(120),
	`owner` varchar(255),
	`validUntil` bigint,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `standards_evidence_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `standards_assessments_project_status_idx` ON `standards_assessments` (`projectId`,`status`);--> statement-breakpoint
CREATE INDEX `standards_evidence_project_family_idx` ON `standards_evidence` (`projectId`,`familyKey`);