import { beforeEach, describe, expect, it } from "vitest";
import { DomainError } from "@/lib/services/order/domainError";
import { OrderSync } from "@/lib/services/order/orderSync";
import { ReconcileOrder } from "@/lib/services/order/reconcileOrder";
import type { OrderSyncProps, OrderSyncStatus } from "@/lib/types/order.types";
import type { SalesDocument, StoreOrder } from "@/lib/types/order.types";

const HOUR = 60 * 60 * 1000;
const start = new Date("2026-01-10T12:00:00.000Z");
const MARKER = "[BC-COUPON: SAVE10]";

class World {
  now = start;
  records = new Map<number, OrderSyncProps>();
  order: StoreOrder | null = { id: 101, statusId: 11, couponCodes: ["SAVE10"] };
  documents: SalesDocument[] = [];
  notesWritten: string[] = [];
  apiCalls: string[] = [];
  failing: "get" | "find" | "update" | "save" | null = null;
  duringSave: (() => void) | null = null;
  // Runs once after an execution has read the documents, as a concurrent trigger would.
  duringFind: (() => Promise<void>) | null = null;

  private call(name: "get" | "find" | "update" | "save") {
    if (name !== "save") this.apiCalls.push(name);
    if (this.failing === name) throw new Error("NETWORK_DOWN");
  }

  useCase = new ReconcileOrder(
    {
      findByOrderId: async (orderId) => {
        const props = this.records.get(orderId);
        return props ? OrderSync.restore(props) : null;
      },
      save: async (sync) => {
        this.duringSave?.();
        this.call("save");
        const props = sync.toProps();
        if ((this.records.get(props.orderId)?.version ?? 0) !== props.version) throw new DomainError("SAVE_CONFLICT");
        this.records.set(props.orderId, { ...props, version: props.version + 1 });
      },
    },
    {
      get: async () => {
        this.call("get");
        return this.order;
      },
    },
    {
      findByOrderId: async () => {
        this.call("find");
        const found = this.documents.map((document) => ({ ...document }));
        const concurrent = this.duringFind;
        this.duringFind = null;
        await concurrent?.();
        return found;
      },
      updateNote: async (document, note) => {
        this.call("update");
        const current = this.documents.find((stored) => stored.id === document.id);
        if (current?.syncToken !== document.syncToken) throw new Error("STALE_SYNC_TOKEN");
        this.notesWritten.push(note);
        const syncToken = String(Number(document.syncToken) + 1);
        this.documents = this.documents.map((stored) => (stored === current ? { ...stored, note, syncToken } : stored));
      },
    },
    { now: () => this.now },
  );

  run() {
    return this.useCase.execute({ orderId: 101 });
  }

  get record() {
    return this.records.get(101);
  }
}

const invoice = (id: string, note: string | null = null): SalesDocument => ({
  id,
  type: "Invoice",
  syncToken: "0",
  note,
});

let world: World;
beforeEach(() => {
  world = new World();
});

describe("ReconcileOrder", () => {
  it("writes the marker on the single document and syncs the order", async () => {
    world.documents = [invoice("145", "Call first")];

    await expect(world.run()).resolves.toBe("synced");
    expect(world.notesWritten).toEqual([`Call first\n${MARKER}`]);
    expect(world.record).toMatchObject({
      status: "synced",
      couponCodes: ["SAVE10"],
      documentId: "145",
      documentType: "Invoice",
      attempts: 1,
    });
  });

  it("syncs without writing when the marker is already there", async () => {
    world.documents = [invoice("145", MARKER)];

    await expect(world.run()).resolves.toBe("synced");
    expect(world.notesWritten).toEqual([]);
  });

  it.each<OrderSyncStatus>(["synced", "no_coupon", "expired", "failed"])(
    "returns %s without calling any API",
    async (status) => {
      world.records.set(101, { ...OrderSync.receive({ orderId: 101, now: start }).toProps(), status });

      await expect(world.run()).resolves.toBe(status);
      expect(world.apiCalls).toEqual([]);
      expect(world.record?.attempts).toBe(0);
    },
  );

  it("fails when the order does not exist", async () => {
    world.order = null;

    await expect(world.run()).resolves.toBe("failed");
    expect(world.record).toMatchObject({ failureReason: "ORDER_NOT_FOUND", attempts: 1 });
  });

  it.each([0, 5, 6])("keeps an order with status %i as received without looking for documents", async (statusId) => {
    world.order = { id: 101, statusId, couponCodes: ["SAVE10"] };

    await expect(world.run()).resolves.toBe("received");
    expect(world.apiCalls).toEqual(["get"]);
    expect(world.record).toMatchObject({ status: "received", attempts: 1 });
  });

  it("finishes an order without coupon", async () => {
    world.order = { id: 101, statusId: 11, couponCodes: [] };

    await expect(world.run()).resolves.toBe("no_coupon");
    expect(world.apiCalls).toEqual(["get"]);
    expect(world.record?.status).toBe("no_coupon");
  });

  it("waits while there is no document", async () => {
    await expect(world.run()).resolves.toBe("waiting_document");
    await expect(world.run()).resolves.toBe("waiting_document");
    expect(world.record).toMatchObject({ couponCodes: ["SAVE10"], attempts: 2 });
  });

  it("expires when there is still no document after 72 hours", async () => {
    await world.run();
    world.now = new Date(start.getTime() + 72 * HOUR);

    await expect(world.run()).resolves.toBe("expired");
    expect(world.record?.status).toBe("expired");
  });

  it("still waits for the document when the order became a sale after 72 hours", async () => {
    world.order = { id: 101, statusId: 0, couponCodes: ["SAVE10"] };
    await world.run();
    world.order = { id: 101, statusId: 11, couponCodes: ["SAVE10"] };
    world.now = new Date(start.getTime() + 80 * HOUR);

    await expect(world.run()).resolves.toBe("waiting_document");
  });

  it("stops waiting when the order is cancelled", async () => {
    await world.run();
    world.order = { id: 101, statusId: 5, couponCodes: ["SAVE10"] };

    await expect(world.run()).resolves.toBe("received");
  });

  it("treats blank codes as no coupon", async () => {
    world.order = { id: 101, statusId: 11, couponCodes: [" "] };

    await expect(world.run()).resolves.toBe("no_coupon");
  });

  it("fails when more than one document matches", async () => {
    world.documents = [invoice("145"), invoice("146")];

    await expect(world.run()).resolves.toBe("failed");
    expect(world.record?.failureReason).toBe("MULTIPLE_DOCUMENTS");
    expect(world.notesWritten).toEqual([]);
  });

  it.each([
    ["NOTE_TOO_LONG", ["SAVE10"], "x".repeat(4000)],
    ["COUPON_CODE_INVALID", ["A,B"], null],
  ])("fails with %s", async (reason, couponCodes, note) => {
    world.order = { id: 101, statusId: 11, couponCodes };
    world.documents = [invoice("145", note)];

    await expect(world.run()).resolves.toBe("failed");
    expect(world.record?.failureReason).toBe(reason);
    expect(world.notesWritten).toEqual([]);
  });

  it.each(["get", "find", "update"] as const)("saves the attempt and rethrows when %s fails", async (failing) => {
    world.documents = [invoice("145")];
    world.failing = failing;

    await expect(world.run()).rejects.toThrow("NETWORK_DOWN");
    expect(world.record).toMatchObject({ status: "received", attempts: 1 });
  });

  it("releases a held order when the run fails, so it is tried again", async () => {
    world.order = { id: 101, statusId: 0, couponCodes: ["SAVE10"] };
    await world.run();
    expect(world.record?.heldSince).toEqual(start);
    world.failing = "get";

    await expect(world.run()).rejects.toThrow("NETWORK_DOWN");
    expect(world.record).toMatchObject({ status: "received", heldSince: null, attempts: 2 });
  });

  it("keeps the first error when saving the attempt also fails", async () => {
    world.failing = "get";
    world.duringSave = () => {
      throw new Error("DATABASE_DOWN");
    };

    await expect(world.run()).rejects.toThrow("NETWORK_DOWN");
  });

  it("writes the note only once when run twice", async () => {
    world.documents = [invoice("145")];

    await world.run();
    await world.run();

    expect(world.notesWritten).toEqual([MARKER]);
  });

  it("does not duplicate the marker after a crash between writing the note and saving", async () => {
    world.documents = [invoice("145")];
    world.failing = "save";
    await expect(world.run()).rejects.toThrow("NETWORK_DOWN");
    world.failing = null;

    await expect(world.run()).resolves.toBe("synced");
    expect(world.notesWritten).toEqual([MARKER]);
    expect(world.documents[0].note).toBe(MARKER);
  });

  it("records why a run could not finish, until a run gets through", async () => {
    world.failing = "find";
    await expect(world.run()).rejects.toThrow("NETWORK_DOWN");
    expect(world.record).toMatchObject({ status: "received", failureReason: "UNEXPECTED" });

    world.failing = null;
    await expect(world.run()).resolves.toBe("waiting_document");
    expect(world.record?.failureReason).toBeNull();
  });

  it("does not let a slow run expire an order that another run has synced", async () => {
    await world.run();
    world.now = new Date(start.getTime() + 72 * HOUR);
    world.duringFind = async () => {
      world.documents = [invoice("145")];
      await world.run();
    };

    await expect(world.run()).rejects.toThrow("SAVE_CONFLICT");
    expect(world.record).toMatchObject({ status: "synced", documentId: "145", attempts: 2 });
  });

  it("keeps the first result when two first events run together", async () => {
    world.documents = [invoice("145")];
    world.duringFind = async () => {
      await world.run();
    };

    await expect(world.run()).rejects.toThrow("STALE_SYNC_TOKEN");
    expect(world.record).toMatchObject({ status: "synced", documentId: "145", attempts: 1 });
    expect(world.notesWritten).toEqual([MARKER]);
  });
});
