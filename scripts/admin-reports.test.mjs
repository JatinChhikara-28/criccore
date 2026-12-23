import {it,expect} from "vitest";
import {csv,reportRows,workbook} from "../lib/adminReports.mjs";

it("exports only approved report fields and quotes spreadsheet formulas",async()=>{
  const rows=reportRows("user",[{id:2,title:'  =SUM(1,2)',email:'name"@example.invalid',passwordHash:"private",tokenHash:"secret"}]);
  const file=csv(rows);
  expect(file).toContain('"\'  =SUM(1,2)"');
  expect(file).toContain('"name""@example.invalid"');
  expect(file).not.toMatch(/private|secret/);
  expect((await workbook(rows)).subarray(0,2).toString()).toBe("PK");
});

it("does not export session identifiers",()=>{
  expect(csv(reportRows("session",[{id:"private-id",ownerId:1,title:"Device"}]))).not.toContain("private-id");
});
