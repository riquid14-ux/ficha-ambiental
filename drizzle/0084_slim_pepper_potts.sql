CREATE TABLE `sin01_certification_workspaces` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`year` int NOT NULL,
	`stateJson` mediumtext NOT NULL,
	`revision` int NOT NULL,
	`createdAt` bigint NOT NULL,
	`createdBy` int NOT NULL,
	`updatedAt` bigint NOT NULL,
	`updatedBy` int NOT NULL,
	`updatedByName` varchar(255) NOT NULL,
	CONSTRAINT `sin01_certification_workspaces_id` PRIMARY KEY(`id`),
	CONSTRAINT `sin01_certification_workspace_project_year_uq` UNIQUE(`projectId`,`year`)
);
