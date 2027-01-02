import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { UserContext } from "@/context/UserContext";
import UserProfile from "@/components/header/profile";
import { ModeToggle } from "@/components/header/theme-selector";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/actions/auth", () => ({ signoff: vi.fn() }));
const theme = vi.hoisted(() => ({ resolvedTheme: "light", setTheme: vi.fn() }));
vi.mock("next-themes", () => ({ useTheme: () => theme }));

it("keeps header menus from locking page scrolling", async () => {
  const user = userEvent.setup();
  render(
    <UserContext.Provider value={{ id: "author", name: "HunterX", isAuth: true }}>
      <UserProfile />
      <ModeToggle />
    </UserContext.Provider>,
  );

  await user.click(screen.getByRole("button", { name: "个人账户" }));
  expect(await screen.findByRole("menuitem", { name: "文章管理" })).toBeInTheDocument();
  await waitFor(() => expect(document.body).not.toHaveAttribute("data-scroll-locked"));

  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("menuitem", { name: "文章管理" })).toBeNull());

  await user.click(screen.getByRole("button", { name: "切换主题" }));
  expect(theme.setTheme).toHaveBeenCalledWith("dark");
  await waitFor(() => expect(document.body).not.toHaveAttribute("data-scroll-locked"));
});
