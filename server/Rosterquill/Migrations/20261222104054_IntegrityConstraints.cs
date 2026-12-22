using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Rosterquill.Migrations
{
    /// <inheritdoc />
    public partial class IntegrityConstraints : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddCheckConstraint(
                name: "CK_Timetable_Times",
                table: "Timetables",
                sql: "[EndsAt] > [StartsAt]");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Receipt_Amount",
                table: "Receipts",
                sql: "CAST([Amount] AS DECIMAL(18,2)) > 0 AND [Kind] IN ('Payment','Refund')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Invoice_Balance",
                table: "Invoices",
                sql: "CAST([Amount] AS DECIMAL(18,2)) >= 0 AND CAST([Discount] AS DECIMAL(18,2)) >= 0 AND CAST([Paid] AS DECIMAL(18,2)) >= 0 AND CAST([Paid] AS DECIMAL(18,2)) <= CAST([Amount] AS DECIMAL(18,2)) AND [Status] IN ('Unpaid','Partial','Paid')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Grade_Marks",
                table: "Grades",
                sql: "[Marks] >= 0 AND [Marks] <= 1000 AND [Status] IN ('Draft','Submitted','Published')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Fee_Amount",
                table: "FeeStructures",
                sql: "CAST([Amount] AS DECIMAL(18,2)) >= 1 AND CAST([Amount] AS DECIMAL(18,2)) <= 100000000");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Enrollment_Status",
                table: "Enrollments",
                sql: "[Status] IN ('Enrolled','Completed','Withdrawn')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Course_Capacity",
                table: "Courses",
                sql: "[Capacity] >= 1 AND [Capacity] <= 500 AND [Credits] >= 1 AND [Credits] <= 24");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Batch_Dates",
                table: "Batches",
                sql: "[EndsOn] > [StartsOn]");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Attendance_Status",
                table: "Attendances",
                sql: "[Status] IN ('Present','Absent','Late','Excused')");

            migrationBuilder.AddCheckConstraint(
                name: "CK_Assessment_Marks",
                table: "Assessments",
                sql: "[MaximumMarks] >= 1 AND [MaximumMarks] <= 1000");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropCheckConstraint(
                name: "CK_Timetable_Times",
                table: "Timetables");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Receipt_Amount",
                table: "Receipts");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Invoice_Balance",
                table: "Invoices");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Grade_Marks",
                table: "Grades");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Fee_Amount",
                table: "FeeStructures");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Enrollment_Status",
                table: "Enrollments");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Course_Capacity",
                table: "Courses");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Batch_Dates",
                table: "Batches");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Attendance_Status",
                table: "Attendances");

            migrationBuilder.DropCheckConstraint(
                name: "CK_Assessment_Marks",
                table: "Assessments");
        }
    }
}
