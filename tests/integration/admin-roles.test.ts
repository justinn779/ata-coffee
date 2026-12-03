/**
 * 管理員名單提權防護：只有 ADMIN 可新增／修改／刪除；不可刪除或降級最後一位 ADMIN。
 */
import type { Auth } from "firebase-admin/auth";
import { beforeEach, describe, expect, it } from "vitest";
import { runOp, type OpCtx } from "../../functions/src/ops";
import { C } from "../../functions/src/types";
import { ctx, db, docs, resetDb } from "../helpers";

beforeEach(async () => {
  await resetDb();
});

function mockAuth() {
  const users = new Map<string, { email: string; password: string }>();
  let n = 0;
  const auth = {
    async createUser(u: { email: string; password: string; displayName?: string }) {
      if ([...users.values()].some((x) => x.email === u.email)) {
        const e = new Error("exists") as Error & { code?: string };
        e.code = "auth/email-already-exists";
        throw e;
      }
      const uid = `auth-${++n}`;
      users.set(uid, { email: u.email, password: u.password });
      return { uid };
    },
    async updateUser(uid: string, u: { password?: string }) {
      const cur = users.get(uid);
      if (!cur) {
        const e = new Error("missing") as Error & { code?: string };
        e.code = "auth/user-not-found";
        throw e;
      }
      if (u.password) cur.password = u.password;
    },
    async deleteUser(uid: string) {
      users.delete(uid);
    },
  };
  return { users, auth: auth as unknown as Auth };
}

async function seedAdmin(id: string, role: "ADMIN" | "STAFF" | "VIEWER", name = id) {
  await db.collection(C.admins).doc(id).set({ email: `${id}@test.local`, name, role, createdAt: "2026-12-01T00:00:00.000Z" });
}

function asUser(userId: string, auth?: Auth): OpCtx {
  return { ...ctx, actor: { userId, name: userId }, auth: auth ?? ctx.auth };
}

const addInput = { email: "staff@test.local", name: "櫃檯", password: "secret1", role: "STAFF" };

describe("管理員角色檢查", () => {
  it("STAFF 與 VIEWER 不能新增、修改或刪除管理員", async () => {
    await seedAdmin("admin-a", "ADMIN", "主管");
    await seedAdmin("staff-1", "STAFF", "櫃檯");
    await seedAdmin("viewer-1", "VIEWER", "只讀");
    const { auth, users } = mockAuth();
    for (const id of ["staff-1", "viewer-1"]) {
      const c = asUser(id, auth);
      await expect(runOp("admin.add", addInput, c)).rejects.toThrow(/只有 ADMIN 可以管理管理員帳號/);
      await expect(runOp("admin.update", { id: "staff-1", name: "櫃檯", role: "ADMIN" }, c)).rejects.toThrow(/只有 ADMIN 可以管理管理員帳號/);
      await expect(runOp("admin.delete", { id: "admin-a" }, c)).rejects.toThrow(/只有 ADMIN 可以管理管理員帳號/);
    }
    expect(users.size).toBe(0);
    expect((await docs(C.admins)).map((a) => a.role).sort()).toEqual(["ADMIN", "STAFF", "VIEWER"]);
  });

  it("沒有管理員文件的呼叫者也不能操作", async () => {
    await expect(runOp("admin.add", addInput, asUser("outsider"))).rejects.toThrow(/只有 ADMIN 可以管理管理員帳號/);
  });

  it("ADMIN 可以新增、改名、改角色與刪除；STAFF 不能把自己升成 ADMIN", async () => {
    await seedAdmin("admin-a", "ADMIN", "主管");
    const { auth, users } = mockAuth();
    const admin = asUser("admin-a", auth);
    const created = (await runOp("admin.add", addInput, admin)) as { message: string };
    expect(created.message).toMatch(/已新增管理員/);
    const staff = (await docs(C.admins)).find((a) => a.email === "staff@test.local")!;
    expect(staff.role).toBe("STAFF");
    expect(users.get(staff.id)?.password).toBe("secret1");

    await expect(runOp("admin.update", { id: staff.id, name: "櫃檯", role: "ADMIN" }, asUser(staff.id, auth))).rejects.toThrow(/只有 ADMIN/);

    await runOp("admin.update", { id: staff.id, name: "櫃檯乙", role: "STAFF", password: "secret2" }, admin);
    expect((await docs(C.admins)).find((a) => a.id === staff.id)?.name).toBe("櫃檯乙");
    expect(users.get(staff.id)?.password).toBe("secret2");

    await runOp("admin.delete", { id: staff.id }, admin);
    expect((await docs(C.admins)).some((a) => a.id === staff.id)).toBe(false);
    expect(users.has(staff.id)).toBe(false);
  });

  it("不可刪除或降級最後一位 ADMIN，也不可把自己降級到沒有 ADMIN", async () => {
    await seedAdmin("admin-a", "ADMIN", "主管");
    await seedAdmin("staff-1", "STAFF", "櫃檯");
    const { auth } = mockAuth();
    const admin = asUser("admin-a", auth);

    await expect(runOp("admin.update", { id: "admin-a", name: "主管", role: "STAFF" }, admin)).rejects.toThrow(/不可將自己降級/);
    await expect(runOp("admin.delete", { id: "admin-a" }, admin)).rejects.toThrow(/不能刪除自己的管理員帳號/);
    await expect(runOp("admin.update", { id: "staff-1", name: "櫃檯", role: "VIEWER" }, admin)).resolves.toMatchObject({ message: "已更新管理員" });
    expect((await docs(C.admins)).find((a) => a.id === "admin-a")?.role).toBe("ADMIN");

    await runOp("admin.update", { id: "admin-a", name: "主管改名", role: "ADMIN" }, admin);
    expect((await docs(C.admins)).find((a) => a.id === "admin-a")?.name).toBe("主管改名");

    const second = await runOp("admin.add", { email: "boss2@test.local", name: "副主管", password: "secret1", role: "ADMIN" }, admin);
    expect(second).toMatchObject({ message: "已新增管理員" });
    const adminB = (await docs(C.admins)).find((a) => a.email === "boss2@test.local")!;

    await runOp("admin.update", { id: "admin-a", name: "主管", role: "STAFF" }, admin);
    expect((await docs(C.admins)).find((a) => a.id === "admin-a")?.role).toBe("STAFF");

    const boss = asUser(adminB.id, auth);
    await expect(runOp("admin.update", { id: adminB.id, name: "副主管", role: "VIEWER" }, boss)).rejects.toThrow(/不可將自己降級/);
    await expect(runOp("admin.delete", { id: "admin-a" }, boss)).resolves.toMatchObject({ message: "已刪除管理員" });
    await expect(runOp("admin.update", { id: adminB.id, name: "副主管", role: "STAFF" }, boss)).rejects.toThrow(/不可將自己降級/);
    await expect(runOp("admin.delete", { id: adminB.id }, boss)).rejects.toThrow(/不能刪除自己的管理員帳號/);
    expect((await docs(C.admins)).filter((a) => a.role === "ADMIN")).toHaveLength(1);
  });

  it("兩位 ADMIN 時可以刪除其中一位；不能刪到一個都不剩", async () => {
    await seedAdmin("admin-a", "ADMIN", "主管");
    await seedAdmin("admin-b", "ADMIN", "副主管");
    const { auth } = mockAuth();
    await runOp("admin.delete", { id: "admin-b" }, asUser("admin-a", auth));
    expect((await docs(C.admins)).map((a) => a.id)).toEqual(["admin-a"]);
    await seedAdmin("admin-c", "ADMIN", "第三者");
    await runOp("admin.update", { id: "admin-c", name: "第三者", role: "STAFF" }, asUser("admin-a", auth));
    await expect(runOp("admin.delete", { id: "admin-a" }, asUser("admin-c", auth))).rejects.toThrow(/只有 ADMIN/);
    expect(await docs(C.admins)).toHaveLength(2);
  });
});
