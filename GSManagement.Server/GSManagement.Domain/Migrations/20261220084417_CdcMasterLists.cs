using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace GSManagement.Domain.Migrations
{
    /// <inheritdoc />
    public partial class CdcMasterLists : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // 1. The new table.
            migrationBuilder.CreateTable(
                name: "CdcMasterLists",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    ClientId = table.Column<int>(type: "integer", nullable: false),
                    CdcNo = table.Column<string>(type: "character varying(60)", maxLength: 60, nullable: false),
                    ApprovedDate = table.Column<DateOnly>(type: "date", nullable: true),
                    ValidUntil = table.Column<DateOnly>(type: "date", nullable: true),
                    IsOpen = table.Column<bool>(type: "boolean", nullable: false, defaultValue: true),
                    Notes = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CdcMasterLists", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CdcMasterLists_Clients_ClientId",
                        column: x => x.ClientId,
                        principalTable: "Clients",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CdcMasterLists_ClientId_CdcNo",
                table: "CdcMasterLists",
                columns: new[] { "ClientId", "CdcNo" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_CdcMasterLists_ValidUntil",
                table: "CdcMasterLists",
                column: "ValidUntil");

            // 2. One list per client that had a CDC number or items, from the client's old fields.
            migrationBuilder.Sql("""
                INSERT INTO "CdcMasterLists" ("ClientId", "CdcNo", "ValidUntil", "IsOpen", "CreatedAt")
                SELECT c."Id",
                       COALESCE(NULLIF(UPPER(TRIM(c."CdcNo")), ''), 'CDC-' || c."Id"),
                       c."CdcValidUntil", TRUE, NOW()
                FROM "Clients" c
                WHERE NULLIF(TRIM(c."CdcNo"), '') IS NOT NULL
                   OR EXISTS (SELECT 1 FROM "CdcItems" i WHERE i."ClientId" = c."Id");
                """);

            // 3. Items move from their client to that client's list.
            migrationBuilder.DropForeignKey(
                name: "FK_CdcItems_Clients_ClientId",
                table: "CdcItems");

            migrationBuilder.Sql("""
                UPDATE "CdcItems" i SET "ClientId" = l."Id"
                FROM "CdcMasterLists" l WHERE l."ClientId" = i."ClientId";
                """);

            migrationBuilder.RenameColumn(
                name: "ClientId",
                table: "CdcItems",
                newName: "MasterListId");

            migrationBuilder.RenameIndex(
                name: "IX_CdcItems_ClientId_DeclareRef",
                table: "CdcItems",
                newName: "IX_CdcItems_MasterListId_DeclareRef");

            migrationBuilder.AddForeignKey(
                name: "FK_CdcItems_CdcMasterLists_MasterListId",
                table: "CdcItems",
                column: "MasterListId",
                principalTable: "CdcMasterLists",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            // 4. The client's own CDC fields are now on its lists.
            migrationBuilder.DropColumn(
                name: "CdcNo",
                table: "Clients");

            migrationBuilder.DropColumn(
                name: "CdcValidUntil",
                table: "Clients");
        }

        /// <summary>
        /// Goes back to one list per client: the client keeps its newest list's number and date, and
        /// items return to their client. Fails if two lists of a client share a Declare ref.
        /// </summary>
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CdcNo",
                table: "Clients",
                type: "character varying(60)",
                maxLength: 60,
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "CdcValidUntil",
                table: "Clients",
                type: "date",
                nullable: true);

            migrationBuilder.Sql("""
                UPDATE "Clients" c SET "CdcNo" = l."CdcNo", "CdcValidUntil" = l."ValidUntil"
                FROM (SELECT DISTINCT ON ("ClientId") "ClientId", "CdcNo", "ValidUntil"
                      FROM "CdcMasterLists" ORDER BY "ClientId", "IsOpen" DESC, "Id" DESC) l
                WHERE l."ClientId" = c."Id";
                """);

            migrationBuilder.DropForeignKey(
                name: "FK_CdcItems_CdcMasterLists_MasterListId",
                table: "CdcItems");

            migrationBuilder.Sql("""
                UPDATE "CdcItems" i SET "MasterListId" = l."ClientId"
                FROM "CdcMasterLists" l WHERE l."Id" = i."MasterListId";
                """);

            migrationBuilder.RenameColumn(
                name: "MasterListId",
                table: "CdcItems",
                newName: "ClientId");

            migrationBuilder.RenameIndex(
                name: "IX_CdcItems_MasterListId_DeclareRef",
                table: "CdcItems",
                newName: "IX_CdcItems_ClientId_DeclareRef");

            migrationBuilder.AddForeignKey(
                name: "FK_CdcItems_Clients_ClientId",
                table: "CdcItems",
                column: "ClientId",
                principalTable: "Clients",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.DropTable(
                name: "CdcMasterLists");
        }
    }
}
