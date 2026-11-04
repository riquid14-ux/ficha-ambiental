CREATE TABLE `project_standards_matrices` (
	`projectId` int NOT NULL,
	`configJson` mediumtext NOT NULL,
	`cellsJson` mediumtext NOT NULL,
	`revision` int NOT NULL DEFAULT 1,
	`updatedBy` int NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `project_standards_matrices_projectId` PRIMARY KEY(`projectId`)
);
