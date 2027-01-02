import { useState } from "react";
import { Bell, MoreHorizontal } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useInbox, itemKey, inboxError, typeName } from "@/hooks/use-inbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { vi } from "date-fns/locale";

function NotificationBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"all" | "unread">("all");

  const { data, isLoading, error, openItem, change } = useInbox({
    page: 1, size: 15, isRead: tab === "unread" ? false : undefined,
  });
  const notifications = data?.items ?? [];
  const unreadCount = data?.unread ?? 0;

  const handleNavigate = (path: string) => {
    setOpen(false);
    navigate(path);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Thông báo"
          className="relative transition-all hover:bg-secondary/80 cursor-pointer flex items-center justify-center h-10 w-10 rounded-full bg-secondary select-none outline-none"
          title="Thông báo"
        >
          <Bell 
            fill="currentColor"
            className={cn(
              "h-5 w-5 text-foreground",
              unreadCount > 0 && "animate-bell-shake"
            )} 
          />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-[11px] font-bold text-destructive-foreground animate-in zoom-in duration-300 leading-none tabular-nums text-center select-none cursor-pointer">
              {unreadCount > 99 ? "99+" : unreadCount}
            </span>
          )}
        </button>
      </PopoverTrigger>
      
      <PopoverContent className="w-96 p-0 shadow-2xl rounded-xl border-none bg-background/95 backdrop-blur-md overflow-hidden" align="end">
        {/* Header */}
        <div className="p-4 flex items-center justify-between border-b bg-background/50">
          <h3 className="text-xl font-bold tracking-tight">Thông báo</h3>
          <div className="flex gap-1">
            <Button aria-label="Mở trung tâm thông báo" onClick={() => handleNavigate("/notifications")} variant="ghost" size="icon" className="h-8 w-8 rounded-full">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Tabs Filter */}
        <div className="px-4 py-2 flex gap-2 border-b bg-background/30">
          <button
            onClick={() => setTab("all")}
            className={cn(
              "px-3 py-1.5 rounded-full text-sm font-semibold transition-all",
              tab === "all" 
                ? "bg-primary/10 text-primary" 
                : "hover:bg-accent text-muted-foreground"
            )}
          >
            Tất cả
          </button>
          <button
            onClick={() => setTab("unread")}
            className={cn(
              "px-3 py-1.5 rounded-full text-sm font-semibold transition-all",
              tab === "unread" 
                ? "bg-primary/10 text-primary" 
                : "hover:bg-accent text-muted-foreground"
            )}
          >
            Chưa đọc
          </button>
        </div>

        {/* List */}
        <ScrollArea className="h-[450px]">
          <div className="p-2 space-y-1">
            <div className="px-2 py-2 flex items-center justify-between">
              <span className="text-sm font-bold">Mới</span>
              <button 
                onClick={() => handleNavigate("/notifications")}
                className="text-xs text-primary hover:underline font-medium"
              >
                Xem tất cả
              </button>
            </div>

            {error ? <p role="alert" className="p-3 text-sm text-destructive">{inboxError(error, "tải thông báo")}</p> : isLoading ? (
              <div className="p-8 text-center text-muted-foreground text-sm italic">
                Đang tải thông báo...
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-12 text-center flex flex-col items-center gap-3">
                <div className="h-12 w-12 rounded-full bg-accent flex items-center justify-center">
                  <Bell className="h-6 w-6 text-muted-foreground" />
                </div>
                <p className="text-sm text-muted-foreground">Không có thông báo mới nào</p>
              </div>
            ) : (
              notifications.map((notif) => (
                <button type="button"
                  key={itemKey(notif)}
                  disabled={change.isPending}
                  onClick={() => {
                    setOpen(false);
                    openItem(notif, () => navigate("/notifications", { state: { detail: notif } }));
                  }}
                  className="group relative flex w-full text-left gap-3 p-3 rounded-lg hover:bg-accent/50 transition-colors cursor-pointer"
                >
                  <span className="flex-1 space-y-1 pr-4">
                    <span className={cn(
                      "text-sm leading-snug line-clamp-3",
                      !notif.isRead ? "font-bold text-foreground" : "text-muted-foreground"
                    )}>
                      <span className="font-extrabold text-foreground">{notif.title || typeName(notif)}: </span>
                      {notif.message}
                    </span>
                    <span className={cn(
                      "text-xs font-medium",
                      !notif.isRead ? "text-blue-600" : "text-muted-foreground"
                    )}>
                      {notif.createdAt ? formatDistanceToNow(new Date(notif.createdAt), { addSuffix: true, locale: vi }) : "Vừa xong"}
                    </span>
                  </span>

                  {!notif.isRead && (
                    <span className="absolute right-3 top-1/2 -translate-y-1/2">
                      <span className="block h-2.5 w-2.5 bg-blue-600 rounded-full" />
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </ScrollArea>

        {/* Footer */}
        <div className="p-2 border-t bg-background/50">
          <Button 
            variant="ghost" 
            className="w-full justify-center text-sm font-semibold py-6 rounded-lg hover:bg-accent"
            onClick={() => handleNavigate("/notifications")}
          >
            Xem thông báo trước đó
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default NotificationBell;
