-- ISO is a single corporate management system, not a per-building scorecard.
-- Existing project assessments/evidence are preserved, never silently merged or approved.
CREATE TABLE `standards_scopes` (
  `scopeKey` varchar(80) NOT NULL,
  `title` varchar(255) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `standards_scopes_scopeKey` PRIMARY KEY(`scopeKey`)
);
--> statement-breakpoint
INSERT INTO `standards_scopes` (`scopeKey`, `title`) VALUES ('corporate', 'Start Campus — Corporate ISO');
--> statement-breakpoint
ALTER TABLE `standards_assessments` MODIFY COLUMN `projectId` int;
--> statement-breakpoint
ALTER TABLE `standards_evidence` MODIFY COLUMN `projectId` int;
--> statement-breakpoint
ALTER TABLE `standards_assessments` ADD `scopeKey` varchar(80) DEFAULT 'corporate' NOT NULL;
--> statement-breakpoint
ALTER TABLE `standards_evidence` ADD `scopeKey` varchar(80) DEFAULT 'corporate' NOT NULL;
--> statement-breakpoint
UPDATE `standards_assessments` SET `scopeKey` = CONCAT('project-', `projectId`) WHERE `projectId` IS NOT NULL;
--> statement-breakpoint
UPDATE `standards_evidence` SET `scopeKey` = CONCAT('project-', `projectId`) WHERE `projectId` IS NOT NULL;
--> statement-breakpoint
ALTER TABLE `standards_assessments` ADD CONSTRAINT `standards_assessments_scope_requirement_uq` UNIQUE(`scopeKey`,`standardId`,`requirementId`);
--> statement-breakpoint
CREATE INDEX `standards_evidence_scope_family_idx` ON `standards_evidence` (`scopeKey`,`familyKey`);
