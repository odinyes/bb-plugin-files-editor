import * as ContextMenu from "@radix-ui/react-context-menu";
import { Icon } from "@/components/ui/icon";
import { usePortalScopeProps } from "@/lib/portal-scope";
import { cn } from "@/lib/utils";

export interface FileContextMenuProps {
  children: React.ReactNode;
  onRevealInFinder: () => void;
}

/**
 * Right-click menu on any file or folder in the Files plugin.
 *
 * Radix's context menu is shimmed by BB so it shares the host's dismissable
 * layer and focus stack; `usePortalScopeProps` keeps plugin styles and Electron
 * hit-testing active inside the portal.
 */
export function FileContextMenu({
  children,
  onRevealInFinder,
}: FileContextMenuProps) {
  const portalScopeProps = usePortalScopeProps();

  return (
    <ContextMenu.Root>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content
          {...portalScopeProps}
          className={cn(
            "z-50 min-w-44 overflow-hidden rounded-md border border-border bg-popover p-1",
            "text-popover-foreground shadow-md",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          )}
        >
          <ContextMenu.Item
            onSelect={onRevealInFinder}
            className={cn(
              "flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-[13px] outline-none select-none",
              "focus:bg-state-hover focus:text-foreground",
              "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
            )}
          >
            <Icon
              name="FolderOpen"
              aria-hidden
              className="size-3.5 shrink-0 text-muted-foreground"
            />
            <span>Reveal in Finder</span>
          </ContextMenu.Item>
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
