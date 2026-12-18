using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GSManagement.Domain.Migrations
{
    /// <inheritdoc />
    public partial class RenamePermitStatuses : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""UPDATE "Shipments" SET "PermitStatus" = CASE "PermitStatus" WHEN 'Verified' THEN 'Verifying' WHEN 'Reviewed' THEN 'Reviewing' END WHERE "PermitStatus" IN ('Verified', 'Reviewed');""");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""UPDATE "Shipments" SET "PermitStatus" = CASE "PermitStatus" WHEN 'Verifying' THEN 'Verified' WHEN 'Reviewing' THEN 'Reviewed' END WHERE "PermitStatus" IN ('Verifying', 'Reviewing');""");
        }
    }
}
