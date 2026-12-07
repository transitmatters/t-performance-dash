import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import classNames from 'classnames';
import { Link } from '../../common/components/general/Link';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '../../common/components/ui/collapsible';
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
} from '../../common/components/ui/sidebar';
import { LINE_OBJECTS } from '../../common/constants/lines';
import { lineColorVar } from '../../common/styles/general';
import { usePageRoute } from '../../common/utils/router';
import { NavPageItems } from './NavPageItems';
import { NAV_LINES, hrefForLine, lineIcon, navGroupsForLine } from './lineNav';

interface NavLinesProps {
  close?: () => void;
}

export const NavLines = ({ close }: NavLinesProps) => {
  const route = usePageRoute();

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Lines</SidebarGroupLabel>
      <SidebarMenu>
        {NAV_LINES.map((line) => {
          const lineObject = LINE_OBJECTS[line];
          const isActive = route.line === line;
          // The open line wears the page's color, which is silver on a Silver Line route.
          const colorKey = isActive ? route.colorKey : line;
          return (
            <Collapsible key={line} asChild open={isActive} className="group/line">
              <SidebarMenuItem
                style={lineColorVar(colorKey)}
                className={classNames('rounded-md', isActive && 'bg-(--line-color)/10')}
              >
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton
                    asChild
                    tooltip={lineObject.name}
                    style={lineColorVar(colorKey)}
                    className={classNames(
                      'group-data-[collapsible=icon]:justify-center hover:bg-transparent',
                      isActive && 'font-semibold'
                    )}
                  >
                    <Link
                      href={hrefForLine(line, route)}
                      aria-current={isActive ? true : undefined}
                      onClick={() => close?.()}
                    >
                      {/* Shown only in the rail, where there's no room for the line's name. */}
                      <FontAwesomeIcon
                        icon={lineIcon(line)}
                        className="hidden size-4 text-(--line-color) group-data-[collapsible=icon]:block"
                      />
                      <span className="truncate group-data-[collapsible=icon]:hidden">
                        {lineObject.name}
                      </span>
                    </Link>
                  </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <SidebarMenuSub className="mx-0 ml-[1.05rem] border-l border-(--line-color)/40 pr-1 pl-4">
                    {navGroupsForLine(line, route).map(({ label, pages }) =>
                      label ? (
                        // A named group, so a screen reader says which group each link is in. The
                        // visible heading is hidden from it, since the group's name already says it.
                        <li key={label} className="min-w-0 pt-2 first:pt-1">
                          <div role="group" aria-label={label} className="flex flex-col gap-1">
                            <span
                              aria-hidden
                              className="px-2 pb-0.5 text-xs font-medium text-sidebar-foreground/60"
                            >
                              {label}
                            </span>
                            <ul className="flex min-w-0 flex-col gap-1">
                              <NavPageItems pages={pages} close={close} />
                            </ul>
                          </div>
                        </li>
                      ) : (
                        <NavPageItems key="pages" pages={pages} close={close} />
                      )
                    )}
                  </SidebarMenuSub>
                </CollapsibleContent>
              </SidebarMenuItem>
            </Collapsible>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
};
