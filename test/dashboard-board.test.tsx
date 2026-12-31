import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DashboardPage from "@/components/dashboard/board";

afterEach(() => vi.unstubAllGlobals());

const button = () => screen.getByRole("button", { name: "立即同步" });

describe("后台同步操作", () => {
  it("关闭写入时不会请求接口", async () => {
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    render(<DashboardPage enabled={false} />);
    expect(screen.getByText("后台写入已关闭")).toBeInTheDocument();
    expect(button()).toBeDisabled();
    await userEvent.click(button());
    expect(request).not.toHaveBeenCalled();
  });

  it("接收过程日志，等待完整结果再显示成功", async () => {
    let stream: ReadableStreamDefaultController<Uint8Array>;
    const response = new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          stream = controller;
        },
      }),
    );
    const request = vi.fn().mockResolvedValue(response);
    vi.stubGlobal("fetch", request);
    render(<DashboardPage enabled />);
    await userEvent.click(button());
    const encoder = new TextEncoder();
    stream.enqueue(encoder.encode("正在获取书架\n[SYNC][RES"));
    expect(await screen.findByText(/正在获取书架/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "同步中…" })).toBeDisabled();
    stream.enqueue(
      encoder.encode(
        'ULT] {"ok":true,"steps":[{"step":"bookshelf","ok":true},{"step":"readingSummary","ok":true}]}\n',
      ),
    );
    stream.close();
    expect(await screen.findByText("同步完成")).toBeInTheDocument();
    expect(screen.getAllByText("已完成")).toHaveLength(2);
    expect(request).toHaveBeenCalledOnce();
    expect(button()).toBeEnabled();
  });

  it("书架更新完成但个别进度失败时显示部分成功", async () => {
    const log =
      '[SYNC][RESULT] {"ok":true,"steps":[{"step":"bookshelf","ok":true,"details":"progressFailed=2, syncTime=1"},{"step":"readingSummary","ok":true}]}';
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(log)));
    render(<DashboardPage enabled />);
    await userEvent.click(button());
    expect(await screen.findByText("2 本进度未更新")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("部分数据未能同步");
  });

  it.each([
    ['[SYNC][RESULT] {"skipped":true,"ok":true}', "服务器已关闭写入，本次同步已跳过"],
    ["[SYNC] Unauthorized\n", "登录已失效或当前账号无权限"],
    [
      '[SYNC][RESULT] {"ok":false,"steps":[{"step":"bookshelf","ok":true},{"step":"readingSummary","ok":false}]}',
      "部分数据未能同步，请查看执行日志",
    ],
    ["[SYNC][FATAL] timeout", "同步失败，请查看执行日志"],
    ['[SYNC][RESULT] {"ok":true', "未收到完整结果，请先核对数据再重试"],
  ])("处理 %s", async (log, label) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(log)));
    render(<DashboardPage enabled />);
    await userEvent.click(button());
    expect(await screen.findByText(label)).toBeInTheDocument();
    expect(screen.queryByText("同步完成")).not.toBeInTheDocument();
    if (log.includes("Unauthorized"))
      expect(screen.getByRole("link", { name: "重新登录" })).toHaveAttribute(
        "href",
        "/auth/signin",
      );
    if (log.includes("skipped")) expect(button()).toBeDisabled();
  });
});
