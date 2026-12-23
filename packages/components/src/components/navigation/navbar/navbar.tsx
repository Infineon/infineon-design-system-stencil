import {
	Component,
	Element,
	Event,
	type EventEmitter,
	h,
	Listen,
	Prop,
	State,
} from "@stencil/core";
import { detectFramework } from "../../../shared/utils/framework-detection";
import { trackComponent } from "../../../shared/utils/tracking";
import { sanitizeHref } from "../../../shared/utils/url-utils";

@Component({
	tag: "ifx-navbar",
	styleUrl: "navbar.scss",
	shadow: true,
})
export class Navbar {
	@Element() el!: HTMLIfxNavbarElement;
	/** Name of the application shown in the navbar. */
	@Prop() readonly applicationName: string = "";
	@State() hasLeftMenuItems: boolean = true;
	/** If true, the navbar is fixed (e.g. sticks to the top). */
	@Prop() readonly fixed: boolean = true;
	/** If true, shows the logo and application name in the navbar. */
	@Prop() readonly showLogoAndAppname: boolean = true;
	@State() searchBarIsOpen: "left" | "right" | undefined;
	@State() isMobileMenuOpen: boolean = false;
	@State() hasLeftSearchBar: boolean = false;
	@State() hasRightSearchBar: boolean = false;
	@State() hasLeftItems: boolean = false;
	@State() hasRightItems: boolean = false;
	/** Link URL for the logo click action. */
	@Prop() readonly logoHref: string = "";
	@State() internalLogoHref: string | undefined;
	/** Where to open the logo link (same tab, new tab, etc.). */
	@Prop() readonly logoHrefTarget: string = "_self";
	/** Selects which logo artwork is displayed. */
	@Prop() readonly logoVariant: "original" | "alternative" = "alternative";
	/** Fill color for the logo artwork. */
	@Prop() readonly logoFill: string = "#1d1d1d";
	@Prop() readonly logoOrientation: "horizontal" | "vertical" = "horizontal";
  /** Accessible label for the logo link. */
  @Prop() readonly logoAriaLabel: string = "Go to application home";
	@State() internalLogoHrefTarget: string = "_self";
	/** Fired when the mobile navbar menu is opened or closed. */
	@Event() ifxNavbarMobileMenuIsOpen: EventEmitter | undefined;

	private initialSearchBarOpen: boolean = false;
	private isResizing: boolean = false;
	private mobileSlotObserver: MutationObserver | undefined;
	private navbarResizeObserver: ResizeObserver | undefined;
	private overflowRestoreWidth: number | undefined;

	private addEventListenersToHandleCustomFocusState() {
		const element = this.el.shadowRoot!.firstChild as HTMLElement;

		if (!element) {
			console.error("element not found");
			return;
		}
		element.tabIndex = -1;

		// Select all a elements in the navbar and set their tabIndex to -1 to make them non-focusable
		const aElements = element.querySelectorAll("a");
		for (let i = 0; i < aElements.length; i++) {
			aElements[i].tabIndex = -1;
		}

		const slot = element.querySelector("slot");
		if (slot) {
			const assignedNodes = slot.assignedNodes();
			for (let i = 0; i < assignedNodes.length; i++) {
				const node = assignedNodes[i] as HTMLElement;
				if (node.nodeName === "IFX-NAVBAR-ITEM") {
					const navbarItem = node as HTMLIfxNavbarItemElement;

					const aElements = navbarItem?.shadowRoot!.querySelectorAll("a");
					for (let i = 0; i < aElements.length; i++) {
						aElements[i].tabIndex = -1;
					}
				}
			}
		}
	}

	@Listen("ifxNavItem")
	clearFirstLayerMenu(event: CustomEvent) {
		if (event.detail.action === "hideFirstLayer") {
			const leftMenuItems = this.getMobileMenuTop();
			for (let i = 0; i < leftMenuItems.length; i++) {
				const item = leftMenuItems[i];
				if (
					!item.isSameNode(event.detail.component) &&
					this.isNavbarItem(item)
				) {
					item.hideComponent();
				}
			}
		}

		if (event.detail.action === "hideSecondLayer") {
			const parent = event.detail.parent;
			const children = parent.children;
			if (this.isNavbarItem(parent)) {
				parent.toggleFirstLayerItem("remove", "add");
			}
			for (let i = 0; i < children.length; i++) {
				const child = children[i];
				if (
					!child.isSameNode(event.detail.component) &&
					this.isNavbarItem(child)
				) {
					child.hideComponent();
				}
			}
		}

		if (event.detail.action === "returnToSecondLayer") {
			const parent = event.detail.parent;
			const children = parent.children;
			if (this.isNavbarItem(parent)) {
				parent.toggleFirstLayerItem("add", "remove");
			}
			for (let i = 0; i < children.length; i++) {
				const child = children[i];
				if (
					!child.isSameNode(event.detail.component) &&
					this.isNavbarItem(child)
				) {
					child.showComponent();
				}
			}
		}

		if (event.detail.action === "show") {
			const leftMenuItems = this.el.querySelectorAll('[slot="left-item"]');
			for (let i = 0; i < leftMenuItems.length; i++) {
				const item = leftMenuItems[i];
				if (
					!item.isSameNode(event.detail.component) &&
					this.isNavbarItem(item)
				) {
					item.showComponent();
				}
			}
		}

		if (event.detail.action === "return") {
			const leftMenuItems = this.getMobileMenuTop();
			for (let i = 0; i < leftMenuItems.length; i++) {
				const item = leftMenuItems[i];
				if (
					!item.isSameNode(event.detail.component) &&
					this.isNavbarItem(item)
				) {
					item.showComponent();
				}
			}
		}

    if (event.detail.action === "closeMobileSidebar") {
      this.closeSidebar();
    }

    if (event.detail.action === "closeDesktopDropdown") {
      const navbarItems = this.el.querySelectorAll("ifx-navbar-item");
      for (let i = 0; i < navbarItems.length; i++) {
        const item = navbarItems[i];
        if (this.isNavbarItem(item)) {
          (
            item as HTMLIfxNavbarItemElement & {
              closeMenu: () => Promise<void>;
            }
          ).closeMenu();
        }
      }
    }
	}

	private isNavbarItem(element: Element): element is HTMLIfxNavbarItemElement {
		return (
			typeof (element as HTMLIfxNavbarItemElement).hideComponent === "function"
		);
	}

	private isNavbarSearchBar(
		element: Element | null
	): element is HTMLIfxSearchBarElement {
		return (
			!!element &&
			typeof (element as HTMLIfxSearchBarElement).close === "function" &&
			typeof (element as HTMLIfxSearchBarElement).open === "function" &&
			typeof (element as HTMLIfxSearchBarElement).close === "function"
		);
	}

	private hideLabelOnMobile(element: Element) {
		element.classList.add("mobile-label-hidden");
	}

	private restoreLabelAfterMobile(element: Element | null) {
		if (!element) return;

		element.classList.remove("mobile-label-hidden");
	}

	private getDesktopNavbarItems(position: "left" | "right") {
		return Array.from(
			this.el.querySelectorAll(`[slot="${position}-item"]`)
		).filter((item): item is HTMLIfxNavbarItemElement =>
			this.isNavbarItem(item)
		);
	}

	private getOverflowEligibleItems() {
		return [
			...this.getDesktopNavbarItems("left"),
			...this.getDesktopNavbarItems("right"),
		].filter((item) => {
			const icon =
				typeof item.icon === "string"
					? item.icon
					: item.getAttribute("icon") ?? "";
			const hasLabel = (item.textContent ?? "").trim() !== "";
			const labelIsVisible =
				typeof item.showLabel === "boolean"
					? item.showLabel
					: item.getAttribute("show-label") !== "false";

			return icon.trim() !== "" && hasLabel && labelIsVisible;
		});
	}

	private getNavbarItemsOverlap() {
		const leftItems = this.getDesktopNavbarItems("left");
		const rightItems = this.getDesktopNavbarItems("right");

		if (!leftItems.length || !rightItems.length) return 0;

		const lastLeftItem = leftItems[leftItems.length - 1];
		const firstRightItem = rightItems[0];
		const leftRect = lastLeftItem.getBoundingClientRect();
		const rightRect = firstRightItem.getBoundingClientRect();

		return Math.max(0, leftRect.right - rightRect.left);
	}

	private hideOverflowLabels() {
		const eligibleItems = this.getOverflowEligibleItems();

		for (const item of eligibleItems) {
			item.setAttribute("data-navbar-overflow-label-hidden", "true");
			item.showLabel = false;
		}
	}

	private restoreOverflowLabels() {
		const hiddenItems = Array.from(
			this.el.querySelectorAll<HTMLIfxNavbarItemElement>(
				'ifx-navbar-item[data-navbar-overflow-label-hidden="true"]'
			)
		);

		for (const item of hiddenItems) {
			if (item.getAttribute("show-label") !== "false") {
				item.showLabel = true;
			}
			item.removeAttribute("data-navbar-overflow-label-hidden");
		}

		this.overflowRestoreWidth = undefined;
	}

	private updateOverflowLabels() {
		if (this.getMediaQueryList().matches || this.searchBarIsOpen) return;

		const container = this.el.shadowRoot?.querySelector(
			".navbar__container"
		) as HTMLElement | null;

		if (!container) return;

		if (this.overflowRestoreWidth !== undefined) {
			if (container.clientWidth >= this.overflowRestoreWidth) {
				this.restoreOverflowLabels();
			}
			return;
		}

		const overlap = this.getNavbarItemsOverlap();
		if (overlap <= 0) return;

		const eligibleItems = this.getOverflowEligibleItems();
		if (!eligibleItems.length) return;

		this.overflowRestoreWidth = container.clientWidth + overlap + 1;
		this.hideOverflowLabels();
	}

	private observeNavbarSize() {
		if (typeof ResizeObserver === "undefined") return;

		const container = this.el.shadowRoot?.querySelector(
			".navbar__container"
		) as HTMLElement | null;
		if (!container) return;

		this.navbarResizeObserver?.disconnect();
		this.navbarResizeObserver = new ResizeObserver(() =>
			this.updateOverflowLabels()
		);
		this.navbarResizeObserver.observe(container);
		for (const item of [
			...this.getDesktopNavbarItems("left"),
			...this.getDesktopNavbarItems("right"),
		]) {
			this.navbarResizeObserver.observe(item);
		}
		this.updateOverflowLabels();
	}

	private getWrappers() {
		const rightSideItemSlot = this.el.shadowRoot!.querySelector(
			'slot[name="right-item"]'
		);
		const rightSideSlot = this.el.shadowRoot!.querySelector(
			".navbar__search--right slot"
		) as HTMLSlotElement | null;
		const leftSideSlot = this.el.shadowRoot!.querySelector(
			".navbar__search--left slot"
		) as HTMLSlotElement | null;
		const navbarProfile = this.el.querySelector("ifx-navbar-profile");
		const leftMenuItems = this.el.querySelectorAll('[slot="left-item"]');
		const rightMenuItems = this.el.querySelectorAll('[slot="right-item"]');
		const topRowWrapper = this.el.shadowRoot!.querySelector(
			".navbar__mobile-list"
		);

		return {
			rightSideItemSlot,
			rightSideSlot,
			leftSideSlot,
			rightAssignedNodes: rightSideSlot?.assignedNodes() ?? [],
			leftAssignedNodes: leftSideSlot?.assignedNodes() ?? [],
			navbarProfile,
			leftMenuItems,
			rightMenuItems,
			topRowWrapper,
		};
	}

	private hideNavItems() {
		const {
			rightAssignedNodes,
			leftAssignedNodes,
			navbarProfile,
			leftMenuItems,
			rightMenuItems,
			topRowWrapper,
		} = this.getWrappers();

		if (rightAssignedNodes.length !== 0) {
			this.searchBarIsOpen = "right";
		} else if (leftAssignedNodes.length !== 0) {
			this.searchBarIsOpen = "left";
		}

		if (navbarProfile) {
			navbarProfile.hideComponent();
		}

		for (let l = 0; l < leftMenuItems.length; l++) {
			if (!topRowWrapper!.classList.contains("expand")) {
				const item = leftMenuItems[l];
				if (this.isNavbarItem(item)) {
					item.hideComponent();
				}
			}
		}

		for (let r = 0; r < rightMenuItems.length; r++) {
			if (topRowWrapper!.classList.contains("expand")) {
				const item = rightMenuItems[r];
				if (this.isNavbarItem(item) && !item.hideOnMobile) {
					item.hideComponent();
				}
			} else {
				const item = rightMenuItems[r];
				if (this.isNavbarItem(item)) {
					item.hideComponent();
				}
			}
		}
	}

	private showNavItems() {
		const { navbarProfile, leftMenuItems, rightMenuItems, topRowWrapper } =
			this.getWrappers();
		this.searchBarIsOpen = undefined;

		if (navbarProfile) {
			navbarProfile.showComponent();
		}

		for (let l = 0; l < leftMenuItems.length; l++) {
			if (!topRowWrapper!.classList.contains("expand")) {
				const item = leftMenuItems[l];
				if (this.isNavbarItem(item)) {
					item.showComponent();
				}
			}
		}

		for (let r = 0; r < rightMenuItems.length; r++) {
			if (topRowWrapper!.classList.contains("expand")) {
				const item = rightMenuItems[r];
				if (this.isNavbarItem(item) && !item.hideOnMobile) {
					item.showComponent();
				}
			} else {
				const item = rightMenuItems[r];
				if (this.isNavbarItem(item)) {
					item.showComponent();
				}
			}
		}
	}

	@Listen("ifxOpen")
	handleSearchBarToggle(event: CustomEvent) {
		if (this.isResizing) return;

		const leftSearchBar = this.getSearchBar("left");
		const rightSearchBar = this.getSearchBar("right");

		if (event.detail) {
			this.hideNavItems();

			if (this.isNavbarSearchBar(leftSearchBar)) {
				leftSearchBar.setAttribute("show-close-button", "true");
			}
			if (this.isNavbarSearchBar(rightSearchBar)) {
				rightSearchBar.setAttribute("show-close-button", "true");
			}
		} else {
			this.showNavItems();

			if (this.isNavbarSearchBar(leftSearchBar)) {
				leftSearchBar.setAttribute("show-close-button", "false");
			}
			if (this.isNavbarSearchBar(rightSearchBar)) {
				rightSearchBar.setAttribute("show-close-button", "false");
			}
		}
	}

	private handleSidebar() {
		const isOpen = !this.isMobileMenuOpen;

		this.isMobileMenuOpen = isOpen;
		this.handleBodyScroll(isOpen ? "hide" : "show");
		this.ifxNavbarMobileMenuIsOpen?.emit(isOpen);
	}

  private closeSidebar() {
    if (!this.isMobileMenuOpen) return;

    this.isMobileMenuOpen = false;
    this.handleBodyScroll("show");
    this.ifxNavbarMobileMenuIsOpen?.emit(false);
  }

	private handleBodyScroll(action: "hide" | "show") {
		const body = this.el.closest("body");

		if (!body) return;

		if (!this.fixed && action === "hide") {
			body.style.overflow = "hidden";
		} else if (action === "show") {
			body.style.overflow = "visible";
		}
	}

	private async setItemMenuPosition() {
		const navbarItems = this.el.querySelectorAll("ifx-navbar-item");
		const navbarProfile = this.el.querySelector("ifx-navbar-profile");

		if (navbarProfile) {
			const itemChildren = navbarProfile.querySelectorAll("ifx-navbar-item");
			if (itemChildren.length !== 0) {
				itemChildren.forEach((item) => {
					if (this.isNavbarItem(item)) {
						item.setMenuItemPosition();
						this.setMenuItemChildrenPosition(item);
					}
				});
			}
		}

		if (navbarItems.length !== 0) {
			for (let i = 0; i < navbarItems.length; i++) {
				const item = navbarItems[i];
				if (!this.isNavbarItem(item)) {
					continue;
				}
				const itemChildren = item.querySelectorAll("ifx-navbar-item");
				if (itemChildren.length !== 0) {
					const hasNestedItems = await item.setItemSideSpecifications();
					if (hasNestedItems) {
						itemChildren.forEach((item) => {
							if (this.isNavbarItem(item)) {
								item.setMenuItemPosition();
								this.setMenuItemChildrenPosition(item);
							}
						});
					}
				}
			}
		}
	}

	private setMenuItemChildrenPosition(item: Element) {
		const itemChildren = item.querySelectorAll("ifx-navbar-item");

		itemChildren.forEach((subItem) => {
			if (this.isNavbarItem(subItem)) {
				subItem.setMenuItemPosition();
				this.setMenuItemChildrenPosition(subItem);
			}
		});
	}

	private getMediaQueryList() {
		return window.matchMedia("(max-width: 800px)");
	}

	async componentDidLoad() {
		const framework = detectFramework();
		trackComponent("ifx-navbar", await framework);
		this.setItemMenuPosition();
		this.addEventListenersToHandleCustomFocusState();
		this.observeNavbarSize();

		const mediaQueryList = this.getMediaQueryList();

		if (mediaQueryList.matches) {
			this.moveNavItemsToSidebar();
		} else {
			const searchBarRight = this.getSearchBar("right");

			if (this.isNavbarSearchBar(searchBarRight)) {
				// ALWAYS closed on desktop initially
				await searchBarRight.close();
				searchBarRight.setAttribute("show-close-button", "false");
			}
		}
	}

	private syncSearchBarSlots() {
		this.hasLeftSearchBar = !!this.el.querySelector('[slot="search-bar-left"]');
		this.hasRightSearchBar = !!this.el.querySelector(
			'[slot="search-bar-right"]'
		);
	}

	private syncNavigationSlots() {
		this.hasLeftItems = !!this.el.querySelector('[slot="left-item"]');
		this.hasRightItems = !!this.el.querySelector('[slot="right-item"]');
	}

	private handleNavigationSlotChange(event: Event, position: "left" | "right") {
		const slot = event.target as HTMLSlotElement;
		const hasAssignedContent =
			slot.assignedElements({ flatten: true }).length > 0;

		if (position === "left") {
			this.hasLeftItems = hasAssignedContent;
			queueMicrotask(() => this.observeNavbarSize());
			return;
		}

		this.hasRightItems = hasAssignedContent;
		queueMicrotask(() => this.observeNavbarSize());
	}

	private handleSearchSlotChange(event: Event, position: "left" | "right") {
		const slot = event.target as HTMLSlotElement;
		const hasAssignedContent =
			slot.assignedElements({ flatten: true }).length > 0;

		if (position === "left") {
			this.hasLeftSearchBar = hasAssignedContent;
			return;
		}

		this.hasRightSearchBar = hasAssignedContent;
	}

	private handleMobileMenuBottom(event: Event) {
		const mobileMenuBottomWrapper = this.el.shadowRoot!.querySelector(
			".navbar__mobile-bottom"
		);
		const slotElement = event.target as HTMLSlotElement;
		const hasItems = slotElement.assignedNodes().length > 0;

		mobileMenuBottomWrapper?.classList.toggle("show", hasItems);
	}

	private handleLogoHrefAndTarget() {
		if (this.logoHref.trim() === "") {
			this.internalLogoHref = undefined;
		} else {
			this.internalLogoHref = this.logoHref;
		}

		if (["_self", "_blank", "_parent"].includes(this.logoHrefTarget.trim())) {
			this.internalLogoHrefTarget = this.logoHrefTarget;
		} else {
			this.internalLogoHrefTarget = "_self";
		}
	}

	componentWillLoad() {
		this.RemoveSpaceOnStorybookSnippet();
		const dropdownMenu = this.el.querySelector("ifx-navbar-menu");
		const leftMenuItems = this.el.querySelectorAll('[slot="left-item"]');
		if (!leftMenuItems.length && !dropdownMenu) {
			this.hasLeftMenuItems = false;
		}
		this.handleLogoHrefAndTarget();
		this.syncSearchBarSlots();
		this.syncNavigationSlots();

		const mediaQueryList = window.matchMedia("(max-width: 800px)");
		mediaQueryList.addEventListener("change", (e) =>
			this.moveNavItemsToSidebar(e)
		);

		this.setInitialStateOnSearchBar();
	}

	private setInitialStateOnSearchBar() {
		const searchBar = this.el.querySelector(
			'[slot="search-bar-left"], [slot="search-bar-right"]'
		) as HTMLIfxSearchBarElement;
		if (searchBar) {
			const isRight = searchBar.getAttribute("slot") === "search-bar-right";

			if (!isRight) {
				const isOpenAttr = searchBar.getAttribute("is-open");
				this.initialSearchBarOpen =
					isOpenAttr === "true" || isOpenAttr === "open";
			} else {
				this.initialSearchBarOpen = false;
			}
			const mediaQueryList = this.getMediaQueryList();
			if (!mediaQueryList.matches) {
				searchBar.setAttribute("show-close-button", "false");
			}
		}
	}

	private getSearchBarLeftWrapper() {
		return this.el.shadowRoot!.querySelector(".navbar__search--left");
	}

	private getMobileMenuTop() {
		const leftMenuItems = this.el.querySelectorAll('[slot="mobile-menu-top"]');
		return leftMenuItems;
	}

	private getMobileMenuBottom() {
		const rightMenuItems = this.el.querySelectorAll(
			'[slot="mobile-menu-bottom"]'
		);
		return rightMenuItems;
	}

	private handleBurgerIcon() {
		const hasMobileItems =
			this.getMobileMenuTop().length > 0 ||
			this.getMobileMenuBottom().length > 0;
		const burgerIcon = this.el.shadowRoot!.querySelector(".navbar__burger");

		burgerIcon?.classList.toggle("navbar__burger--hidden", !hasMobileItems);
	}

	private getSearchBar(position: "left" | "right") {
		return this.el.querySelector(
			`[slot="search-bar-${position}"]`
		) as HTMLIfxSearchBarElement | null;
	}

	private async moveNavItemsToSidebar(e?: MediaQueryListEvent) {
		const topRowWrapper = this.el.shadowRoot!.querySelector(
			".navbar__mobile-list"
		);

		const mediaQueryList = this.getMediaQueryList();
		const matches = e ? e.matches : mediaQueryList.matches;

		if (matches) {
			/* The viewport is 800px wide or less */
			topRowWrapper!.classList.add("expand");

			this.restoreOverflowLabels();
			const allNavbarItems = this.el.querySelectorAll("ifx-navbar-item");
			for (let i = 0; i < allNavbarItems.length; i++) {
				const item = allNavbarItems[i];
				if (this.isNavbarItem(item)) {
					item.showComponent();
				}
			}

			if (this.isMobileMenuOpen) {
				this.handleBodyScroll("hide");
			}

			const searchBarLeft = this.getSearchBar("left");
			if (searchBarLeft) {
				if (this.searchBarIsOpen) {
					if (this.isNavbarSearchBar(searchBarLeft)) {
						searchBarLeft.close();
					}
				}
				const searchBarLeftWrapper = this.getSearchBarLeftWrapper();
				searchBarLeftWrapper!.classList.add("initial");
				searchBarLeft.setAttribute("slot", "search-bar-right");
				searchBarLeft.setAttribute("show-close-button", "true");
				this.hasLeftSearchBar = false;
				this.hasRightSearchBar = true;
			}

			//left-side
			const leftMenuItems = this.el.querySelectorAll('[slot="left-item"]');
			for (let i = 0; i < leftMenuItems.length; i++) {
				const item = leftMenuItems[i];
				item.setAttribute("slot", "mobile-menu-top");
				if (this.isNavbarItem(item)) {
					item.moveChildComponentsIntoSubLayerMenu();
				}

				const searchBar = this.getSearchBar("right");
				if (this.isNavbarSearchBar(searchBar)) {
					await searchBar.close();
				}

				if (this.searchBarIsOpen) {
					if (this.isNavbarItem(item)) {
						item.showComponent();
					}
				}
			}

			//right-side
			const rightMenuItems = this.el.querySelectorAll('[slot="right-item"]');
			for (let i = 0; i < rightMenuItems.length; i++) {
				const item = rightMenuItems[i];
				if (item.tagName.toUpperCase() === "IFX-NAVBAR-PROFILE") {
					this.hideLabelOnMobile(item);
				} else {
					if (this.isNavbarItem(item) && item.hideOnMobile) {
						item.setAttribute("slot", "mobile-menu-bottom");
						item.moveChildComponentsIntoSubLayerMenu();

						if (!item.hasAttribute("data-original-show-label")) {
							item.setAttribute(
								"data-original-show-label",
								String(item.showLabel)
							);
						}
						item.showLabel = true;

						if (this.searchBarIsOpen) {
							item.showComponent();
						}
					} else if (this.isNavbarItem(item)) {
						this.hideLabelOnMobile(item);
					}
				}
			}

			this.handleBurgerIcon();
			this.watchForSlotReset();
		} else {
			/* The viewport is more than 800px wide */
			this.mobileSlotObserver?.disconnect();
			topRowWrapper!.classList.remove("expand");

			this.handleBodyScroll("show");
			const searchBarLeftWrapper = this.getSearchBarLeftWrapper();
			const leftIsInitial = searchBarLeftWrapper!.classList.contains("initial");
			const searchBarRight = this.getSearchBar("right");
			if (leftIsInitial && searchBarRight) {
				if (this.searchBarIsOpen) {
					if (this.isNavbarSearchBar(searchBarRight)) {
						await searchBarRight.close();
					}
				}
				searchBarRight.setAttribute("slot", "search-bar-left");
				searchBarRight.setAttribute("show-close-button", "false");
				this.hasLeftSearchBar = true;
				this.hasRightSearchBar = false;
				searchBarLeftWrapper!.classList.remove("initial");
			}

			const searchBarLeft = this.getSearchBar("left");
			const searchBar = searchBarLeft || this.getSearchBar("right");
			if (this.isNavbarSearchBar(searchBar)) {
				this.isResizing = true;
				const isRight = searchBar.getAttribute("slot") === "search-bar-right";
				if (isRight) {
					await searchBar.close();
					searchBar.setAttribute("show-close-button", "false");
				} else {
					if (this.initialSearchBarOpen) {
						await searchBar.open();
					} else {
						await searchBar.close();
					}
				}
				this.isResizing = false;
			}
			//left-side
			const leftMenuItems = this.getMobileMenuTop();
			for (let i = 0; i < leftMenuItems.length; i++) {
				const item = leftMenuItems[i];
				item.setAttribute("slot", "left-item");
				if (this.isNavbarItem(item)) {
					item.moveChildComponentsBackIntoNavbar();
				}
			}
			//right-side
			const rightMenuItems = this.getMobileMenuBottom();
			const navbarProfileItem = this.el.querySelector("ifx-navbar-profile");
			this.restoreLabelAfterMobile(navbarProfileItem);

      for (let i = 0; i < rightMenuItems.length; i++) {
        const item = rightMenuItems[i];
        item.setAttribute("slot", "right-item");
        if (this.isNavbarItem(item)) {
          item.moveChildComponentsBackIntoNavbar();
          const original = item.getAttribute("data-original-show-label");
          if (original !== null) {
            item.showLabel = original === "true";
            item.removeAttribute("data-original-show-label");
          }
        }
        if (this.searchBarIsOpen) {
          if (this.isNavbarItem(item)) {
            item.hideComponent();
          }
        }
      }
			const visibleRightItems = this.el.querySelectorAll('[slot="right-item"]');
			for (let i = 0; i < visibleRightItems.length; i++) {
				this.restoreLabelAfterMobile(visibleRightItems[i]);
			}
			this.searchBarIsOpen = undefined;
			this.showNavItems();
			this.updateOverflowLabels();
		}
	}

	private watchForSlotReset() {
		this.mobileSlotObserver?.disconnect();
		this.mobileSlotObserver = new MutationObserver((mutations) => {
			for (const mutation of mutations) {
				if (
					mutation.type === "attributes" &&
					mutation.attributeName === "slot" &&
					(mutation.target as Element).getAttribute("slot") === "left-item"
				) {
					this.mobileSlotObserver?.disconnect();
					this.moveNavItemsToSidebar();
					return;
				}
			}
		});

		this.mobileSlotObserver.observe(this.el, {
			attributes: true,
			attributeFilter: ["slot"],
			subtree: true,
		});
	}

	disconnectedCallback() {
		this.mobileSlotObserver?.disconnect();
		this.navbarResizeObserver?.disconnect();
	}

	private RemoveSpaceOnStorybookSnippet() {
		const parent = this.el.parentElement;
		if (parent) {
			const storybookWrapper = parent.closest(".css-xzp052");
			if (storybookWrapper instanceof HTMLElement) {
				storybookWrapper.style.overflow = "visible";
			}
		}
	}

	private getPaneClass(position: "left" | "right") {
		const opposite = position === "left" ? "right" : "left";
		const state =
			this.searchBarIsOpen === position
				? `navbar__${position}--expanded`
				: this.searchBarIsOpen === opposite
				? `navbar__${position}--hidden`
				: "";

		return [`navbar__${position}`, state].filter(Boolean).join(" ");
	}

	private renderLogo() {
		if (!this.showLogoAndAppname) return null;

		const logoClasses = [
			"navbar__logo",
			this.searchBarIsOpen === "left" ? "navbar__logo--hidden" : "",
			this.applicationName && this.hasLeftMenuItems
				? "navbar__logo--divided"
				: "",
		]
			.filter(Boolean)
			.join(" ");

		return (
			<div class={logoClasses} aria-label="Brand">
				<a
					class="navbar__logo-link"
					href={sanitizeHref(this.internalLogoHref)}
					target={this.internalLogoHrefTarget}
					aria-label={this.logoAriaLabel}
          title={this.logoAriaLabel}
				>
					{this.logoVariant === "original" ? (
						<svg
						class="navbar__logo-image"
						width="91"
						height="40"
						viewBox="0 0 91 40"
						fill="none"
						xmlns="http://www.w3.org/2000/svg"
					>
						<g clip-path="url(#clip0_2396_2480)">
							<path
								d="M67.691 26.7766C71.0884 26.7766 72.1461 23.1841 72.1461 19.8802C72.1461 15.4536 70.2871 13.1441 67.691 13.1441C64.4219 13.1441 63.2681 16.7367 63.3001 19.9443C63.3322 23.1199 64.2296 26.7766 67.691 26.7766ZM66.0244 19.8481C66.0244 18.533 66.0244 15.4536 67.691 15.4536C69.4859 15.4536 69.4218 18.5009 69.4218 19.9123C69.4218 21.2595 69.4218 24.5313 67.7551 24.5313C65.9603 24.4992 66.0244 21.2274 66.0244 19.8481ZM57.8195 26.7766C59.1976 26.7766 60.3835 26.2313 61.5053 25.0445L60.5117 23.1841C59.7425 24.018 58.9733 24.4671 58.0438 24.4671C57.2746 24.4671 56.6336 24.018 56.249 23.2482C55.9285 22.5746 55.8644 21.8048 55.8644 20.9708V20.7142H61.6335V20.1368C61.6335 17.282 61.2809 15.7102 60.3835 14.5234C59.7104 13.6253 58.7169 13.1441 57.499 13.1441C56.2169 13.1441 55.1593 13.7215 54.39 14.8442C53.5567 16.0631 53.2042 17.699 53.2042 19.9443C53.1721 24.2426 54.8708 26.7766 57.8195 26.7766ZM57.531 15.2612C58.172 15.2612 58.5566 15.614 58.813 16.1914C59.0053 16.7046 59.1015 17.5707 59.1015 18.5971H55.8644C55.8964 16.3197 56.3772 15.2612 57.531 15.2612ZM74.2614 26.4559H76.7614V16.8329C77.3703 16.0952 78.0754 15.6782 78.5882 15.6782C78.9087 15.6782 79.2292 15.7423 79.4215 15.9989C79.6138 16.2876 79.71 16.7046 79.71 17.699V26.4559H82.21V16.5442C82.21 15.6782 82.1138 14.8121 81.601 14.1706C81.1523 13.5932 80.4472 13.2404 79.5497 13.2404C78.3959 13.2404 77.2101 13.914 76.569 14.6838C76.537 14.0102 76.3126 13.3687 76.2485 13.1441L73.9089 13.7536C74.0371 14.4593 74.2294 15.3253 74.2294 16.8971V26.4559H74.2614ZM45.2236 14.6838C45.1915 14.0102 44.9672 13.3687 44.9031 13.1441L42.5634 13.7536C42.6916 14.4593 42.8839 15.3253 42.8839 16.8971V26.4238H45.3838V16.8008C45.9928 16.0631 46.6979 15.6461 47.2107 15.6461C47.5312 15.6461 47.8517 15.7102 48.044 15.9669C48.2363 16.2555 48.3325 16.6725 48.3325 17.6669V26.4238H50.8324V16.5442C50.8324 15.6782 50.7363 14.8121 50.2235 14.1706C49.7748 13.5932 49.0696 13.2404 48.1722 13.2404C47.0505 13.2404 45.8646 13.914 45.2236 14.6838ZM14.6473 9.07042C16.1216 9.07042 17.3075 7.88359 17.3075 6.40807C17.3075 4.93256 16.1216 3.74573 14.6473 3.74573C13.173 3.74573 11.9871 4.93256 11.9871 6.40807C11.9871 7.88359 13.173 9.07042 14.6473 9.07042ZM26.9227 26.4559V16.5442C26.9227 15.6782 26.8265 14.8121 26.3137 14.1706C25.865 13.5932 25.1599 13.2404 24.2625 13.2404C23.1087 13.2404 21.9228 13.914 21.2818 14.6838C21.2497 14.0102 21.0254 13.3687 20.9613 13.1441L18.6536 13.7857C18.7818 14.4913 18.9741 15.3574 18.9741 16.9291V26.4559H21.4741V16.8329C22.0831 16.0952 22.7882 15.6782 23.301 15.6782C23.6215 15.6782 23.942 15.7423 24.1343 15.9989C24.3266 16.2876 24.4227 16.7046 24.4227 17.699V26.4559H26.9227ZM38.4289 8.36474C37.4994 8.36474 36.7622 9.10249 36.7622 10.0327C36.7622 10.9629 37.4994 11.7007 38.3968 11.7007C39.3263 11.7007 40.0634 10.9629 40.0634 10.0327C40.0634 9.10249 39.3263 8.36474 38.4289 8.36474ZM13.4614 26.4559H15.9614V10.8346L13.4614 11.1554V26.4559ZM33.8777 9.90441C34.3264 9.90441 34.7751 10.0648 35.0635 10.2893L35.7687 8.33266C35.0956 7.85151 34.3584 7.62698 33.429 7.62698C32.788 7.62698 32.1149 7.78736 31.5059 8.26851C30.897 8.78173 30.256 9.80818 30.256 11.7328C30.256 12.5667 30.288 13.4328 30.288 13.4328H29.4226V15.6461H30.288V26.4238H32.8521V15.6782H34.743L35.2238 13.4649H32.8841V11.4762C32.8841 10.5139 33.2687 9.90441 33.8777 9.90441ZM37.1468 26.4559H39.6788V13.2404L37.1468 13.5611V26.4559Z"
								fill="#005DA9"
							/>
							<path
								d="M77.0816 33.5126C68.6203 36.0146 58.3321 37.1052 48.2682 37.1052C22.7239 37.1052 6.24986 29.5993 5.09604 19.6877C4.67938 15.9668 7.59599 12.3422 12.4677 9.26285C11.6023 8.62132 11.0575 7.59488 11.0254 6.44012C3.97427 10.161 0 15.0366 0 19.9764C0 30.9145 19.5188 40.1525 48.5246 39.7676C58.6205 39.6393 67.0498 38.1958 74.6778 35.6939C83.7482 32.7428 89.4532 28.5087 90.8313 26.6483C89.1968 28.1238 85.3186 31.0748 77.0816 33.5126ZM23.2687 4.38723C24.9674 3.80985 27.3712 3.0721 27.3712 3.0721C34.1339 1.21166 41.6017 0.121063 48.5566 0.185215C40.544 -0.295931 33.2365 0.185215 26.8584 1.33997C26.8584 1.33997 24.743 1.69281 22.4675 2.27018C22.4675 2.27018 21.3777 2.55887 20.7047 2.75133C20.0316 2.94379 19.1021 3.2004 19.1021 3.2004C18.4611 3.39286 17.8201 3.6174 17.1791 3.84193C17.8201 4.48346 18.2047 5.31745 18.2368 6.27974C19.3586 5.76652 21.5059 4.99668 23.2687 4.38723Z"
								fill="#E30034"
							/>
						</g>
						<defs>
							<clipPath id="clip0_2396_2480">
								<rect width="91" height="40" fill="white" />
							</clipPath>
						</defs>
						</svg>
					) : this.logoOrientation === "horizontal" ? (
							<svg
								class="navbar__logo-image"
								width="91"
								height="40"
								viewBox="0 0 1919.496 703.897"
								fill="none"
								xmlns="http://www.w3.org/2000/svg"
							>
								<path
									id="horizontal"
									class="cls-1"
									fill={this.logoFill}
									d="M707.315,258.546c0,5.334-2.429,9.918-7.282,13.75-4.855,3.834-10.7,5.75-17.536,5.75s-12.683-1.916-17.536-5.75c-4.855-3.832-7.282-8.416-7.282-13.75,0-5.5,2.427-10.145,7.282-13.938,4.853-3.791,10.7-5.688,17.536-5.688s12.681,1.896,17.536,5.688c4.853,3.793,7.282,8.438,7.282,13.938ZM659.759,435.671h45.624v-139.75h-45.624v139.75ZM845.511,376.671c0,6-1.363,11.146-4.087,15.438-2.726,4.293-6.441,7.584-11.146,9.875-4.707,2.293-10.18,3.438-16.422,3.438-9.214,0-16.473-2.438-21.771-7.312-5.301-4.875-7.951-11.604-7.951-20.188v-82h-45.624v88.875c0,10.834,2.353,20.188,7.059,28.062,4.705,7.875,11.369,13.938,19.988,18.188s18.674,6.375,30.168,6.375c13.969,0,25.387-3.207,34.254-9.625,7.37-5.333,13.177-12.487,17.434-21.448l.623,29.323h43.246v-139.75h-45.772v80.75ZM1000.718,406.608c-3.072.375-5.45.562-7.134.562-5.35,0-9.165-1.041-11.442-3.125-2.28-2.082-3.418-5.291-3.418-9.625v-69.375h30.911v-29.125h-30.911v-33.25h-45.772v33.25h-22.737v29.125h22.737v72.875c0,12.834,4.433,22.668,13.301,29.5,8.865,6.834,21.671,10.25,38.416,10.25,4.556,0,9.337-.25,14.341-.75,5.001-.5,10.031-1.375,15.084-2.625l-6.391-28.75c-1.586.334-3.915.688-6.984,1.062ZM1074.88,244.608c-4.855-3.791-10.7-5.688-17.536-5.688s-12.683,1.896-17.536,5.688c-4.855,3.793-7.282,8.438-7.282,13.938,0,5.334,2.427,9.918,7.282,13.75,4.854,3.834,10.7,5.75,17.536,5.75s12.681-1.916,17.536-5.75c4.854-3.832,7.282-8.416,7.282-13.75,0-5.5-2.429-10.145-7.282-13.938ZM1034.607,435.671h45.624v-139.75h-45.624v139.75ZM1215.937,394.108c-1.835,3.043-4.112,5.605-6.836,7.688-2.726,2.084-5.821,3.688-9.288,4.812-3.469,1.125-7.333,1.688-11.592,1.688-7.728,0-14.218-1.791-19.468-5.375-5.252-3.582-9.239-8.52-11.963-14.812-2.726-6.291-4.087-13.562-4.087-21.812,0-8.416,1.361-15.77,4.087-22.062,2.724-6.291,6.711-11.188,11.963-14.688,5.25-3.5,11.741-5.25,19.468-5.25,4.161,0,7.974.543,11.443,1.625,3.467,1.084,6.514,2.625,9.14,4.625,2.624,2,4.854,4.459,6.688,7.375,1.832,2.918,3.195,6.168,4.087,9.75l42.503-6.5c-1.586-7.25-4.458-13.77-8.62-19.563-4.161-5.791-9.462-10.729-15.901-14.812-6.441-4.082-13.846-7.207-22.217-9.375-8.373-2.166-17.562-3.25-27.567-3.25-16.844,0-31.356,3.021-43.543,9.062-12.186,6.043-21.574,14.459-28.162,25.25-6.59,10.793-9.882,23.438-9.882,37.938,0,14.334,3.292,26.896,9.882,37.688,6.587,10.793,15.976,19.209,28.162,25.25,12.187,6.043,26.699,9.062,43.543,9.062,10.006,0,19.245-1.105,27.716-3.312s15.925-5.395,22.366-9.562c6.439-4.166,11.74-9.188,15.901-15.062s6.984-12.562,8.471-20.062l-42.354-6.5c-.794,3.75-2.106,7.146-3.938,10.188ZM1422.081,319.983c3.913,5.959,5.87,13.105,5.87,21.438v94.25h-43.395v-19.375h-1.486c-2.675,4.334-6.242,8.168-10.7,11.5-4.458,3.334-9.809,5.918-16.05,7.75s-13.475,2.75-21.697,2.75c-10.503,0-19.939-1.543-28.311-4.625-8.373-3.082-14.936-7.729-19.691-13.938-4.755-6.207-7.133-13.895-7.133-23.062,0-7.832,1.684-14.375,5.053-19.625,3.367-5.25,7.974-9.479,13.821-12.688,5.844-3.207,12.506-5.645,19.988-7.312,7.479-1.666,15.381-2.832,23.704-3.5,9.511-.75,17.213-1.5,23.109-2.25,5.894-.75,10.203-1.895,12.929-3.438,2.724-1.541,4.087-3.77,4.087-6.688v-.625c0-3.916-.992-7.207-2.972-9.875-1.983-2.666-4.855-4.707-8.62-6.125-3.766-1.416-8.422-2.125-13.969-2.125s-10.403.709-14.564,2.125c-4.161,1.418-7.579,3.312-10.254,5.688-2.675,2.375-4.558,5.062-5.647,8.062l-41.908-5.625c2.675-8.082,7.331-15,13.969-20.75,6.637-5.75,14.936-10.145,24.893-13.188,9.957-3.041,21.177-4.562,33.66-4.562,9.214,0,18.057.918,26.527,2.75,8.471,1.834,16.073,4.646,22.812,8.438,6.736,3.793,12.061,8.668,15.976,14.625ZM1382.477,370.921c-1.389.75-3.369,1.459-5.944,2.125-2.578.668-5.45,1.25-8.62,1.75-3.172.5-6.292.938-9.363,1.312-3.072.375-5.847.73-8.322,1.062-5.449.584-10.205,1.625-14.267,3.125-4.063,1.5-7.207,3.48-9.437,5.938-2.229,2.459-3.344,5.521-3.344,9.188,0,3.5,1.063,6.459,3.195,8.875,2.129,2.418,5.027,4.25,8.693,5.5,3.664,1.25,7.876,1.875,12.632,1.875,6.836,0,12.855-1.145,18.057-3.438,5.201-2.291,9.288-5.395,12.26-9.312,2.972-3.916,4.458-8.291,4.458-13.125v-14.875ZM1589.085,367.983c-7.927-6.207-19.965-10.688-36.112-13.438l-30.168-5c-7.63-1.332-13.003-3.188-16.124-5.562-3.121-2.375-4.682-5.27-4.682-8.688,0-4.082,2.401-7.395,7.208-9.938,4.804-2.541,10.823-3.812,18.056-3.812,7.925,0,14.267,1.48,19.022,4.438,4.756,2.959,7.974,6.813,9.66,11.563l40.57-5.875c-2.081-7.666-6.093-14.291-12.037-19.875-5.945-5.582-13.772-9.916-23.48-13-9.711-3.082-21.203-4.625-34.478-4.625-14.169,0-26.503,1.75-37.004,5.25-10.502,3.5-18.676,8.5-24.521,15-5.847,6.5-8.768,14.25-8.768,23.25,0,10.5,3.987,19.062,11.963,25.688,7.974,6.625,19.988,11.312,36.038,14.062l28.682,4.875c7.231,1.25,12.581,3.021,16.05,5.312,3.467,2.293,5.202,5.23,5.202,8.812,0,4.084-2.403,7.438-7.208,10.062-4.807,2.625-11.32,3.938-19.542,3.938-9.116,0-16.347-1.604-21.697-4.812-5.351-3.207-9.117-8.02-11.295-14.438l-42.502,6c1.881,8.668,6.116,16.084,12.707,22.25,6.587,6.168,15.084,10.875,25.486,14.125,10.403,3.25,22.34,4.875,35.815,4.875,14.661,0,27.616-1.918,38.861-5.75,11.243-3.832,20.086-9.207,26.527-16.125,6.439-6.916,9.66-15,9.66-24.25,0-10-3.964-18.104-11.889-24.312ZM1731.825,295.921v80.75c0,6-1.363,11.146-4.086,15.438-2.726,4.293-6.441,7.584-11.146,9.875-4.707,2.293-10.18,3.438-16.421,3.438-9.214,0-16.473-2.438-21.771-7.312-5.301-4.875-7.951-11.604-7.951-20.188v-82h-45.624v88.875c0,10.834,2.352,20.188,7.059,28.062,4.705,7.875,11.369,13.938,19.988,18.188,8.619,4.25,18.674,6.375,30.168,6.375,13.969,0,25.387-3.207,34.255-9.625,7.369-5.333,13.177-12.487,17.434-21.448l.622,29.323h43.246v-139.75h-45.772ZM240.735,561.96h-98.798V141.937h98.798v420.023ZM507.209,141.937h-98.797v420.023h98.797V141.937ZM399.765,141.937h-53.811v420.023h53.811V141.937ZM303.213,141.937h-53.831v420.023h53.831V141.937Z"/>
							</svg>
						) : (
							<svg
								class="navbar__logo-image"
								width="91"
								height="40"
								viewBox="0 0 1919.496 703.897"
								fill="none"
								xmlns="http://www.w3.org/2000/svg"
							>
								<path
									id="vertical"
									class="cls-1"
									fill={this.logoFill}
									d="M163.722,631.577c0,2.392-1.089,4.448-3.266,6.167-2.178,1.719-4.799,2.579-7.864,2.579s-5.688-.859-7.864-2.579c-2.177-1.719-3.266-3.774-3.266-6.167,0-2.467,1.088-4.55,3.266-6.251,2.176-1.7,4.799-2.551,7.864-2.551s5.687.851,7.864,2.551c2.176,1.701,3.266,3.784,3.266,6.251ZM142.394,711.013h20.461v-62.674h-20.461v62.674ZM225.699,684.553c0,2.691-.611,4.999-1.833,6.923-1.223,1.925-2.889,3.401-4.998,4.429-2.111,1.028-4.566,1.542-7.365,1.542-4.132,0-7.388-1.093-9.764-3.279-2.377-2.186-3.566-5.204-3.566-9.054v-36.775h-20.461v39.858c0,4.859,1.055,9.054,3.166,12.585,2.11,3.532,5.099,6.251,8.964,8.157,3.866,1.906,8.375,2.859,13.53,2.859,6.265,0,11.385-1.438,15.362-4.317,3.305-2.392,5.91-5.6,7.819-9.619l.279,13.151h19.394v-62.674h-20.527v36.214ZM295.305,697.98c-1.378.168-2.444.252-3.199.252-2.399,0-4.11-.467-5.132-1.401-1.023-.934-1.533-2.373-1.533-4.317v-31.113h13.863v-13.062h-13.863v-14.912h-20.527v14.912h-10.197v13.062h10.197v32.682c0,5.756,1.988,10.166,5.965,13.23,3.976,3.065,9.719,4.597,17.229,4.597,2.043,0,4.187-.112,6.431-.336,2.243-.224,4.499-.617,6.765-1.177l-2.866-12.894c-.711.15-1.756.308-3.132.477ZM328.565,625.327c-2.178-1.7-4.799-2.551-7.864-2.551s-5.688.851-7.864,2.551c-2.177,1.701-3.266,3.784-3.266,6.251,0,2.392,1.088,4.448,3.266,6.167,2.177,1.719,4.799,2.579,7.864,2.579s5.687-.859,7.864-2.579c2.177-1.719,3.266-3.774,3.266-6.167,0-2.467-1.089-4.55-3.266-6.251ZM310.503,711.013h20.461v-62.674h-20.461v62.674ZM391.825,692.374c-.823,1.365-1.844,2.514-3.066,3.448-1.223.935-2.611,1.654-4.165,2.158-1.556.505-3.289.757-5.199.757-3.466,0-6.376-.803-8.731-2.411-2.355-1.606-4.144-3.821-5.365-6.643-1.223-2.821-1.833-6.082-1.833-9.782,0-3.774.61-7.072,1.833-9.894,1.221-2.821,3.01-5.017,5.365-6.587,2.355-1.57,5.265-2.354,8.731-2.354,1.866,0,3.576.244,5.132.729,1.555.486,2.921,1.177,4.099,2.074,1.177.897,2.177,2,2.999,3.307.822,1.309,1.433,2.766,1.833,4.373l19.061-2.915c-.711-3.251-2-6.175-3.866-8.773-1.866-2.597-4.244-4.811-7.131-6.643-2.889-1.831-6.21-3.232-9.964-4.204-3.755-.971-7.876-1.458-12.363-1.458-7.554,0-14.063,1.355-19.528,4.064-5.465,2.71-9.675,6.484-12.63,11.324-2.956,4.84-4.432,10.511-4.432,17.014,0,6.428,1.476,12.062,4.432,16.902,2.954,4.84,7.165,8.615,12.63,11.324,5.465,2.71,11.974,4.064,19.528,4.064,4.487,0,8.631-.496,12.43-1.486,3.799-.99,7.142-2.419,10.031-4.289,2.888-1.868,5.265-4.12,7.131-6.755,1.866-2.635,3.132-5.634,3.799-8.997l-18.995-2.915c-.356,1.682-.944,3.205-1.766,4.569ZM484.275,659.131c1.755,2.672,2.633,5.877,2.633,9.614v42.269h-19.461v-8.689h-.666c-1.2,1.944-2.799,3.663-4.799,5.157-2,1.495-4.399,2.654-7.198,3.476s-6.043,1.233-9.73,1.233c-4.71,0-8.942-.692-12.697-2.074-3.755-1.382-6.698-3.466-8.831-6.251-2.133-2.784-3.199-6.231-3.199-10.343,0-3.512.755-6.447,2.266-8.801,1.51-2.354,3.576-4.251,6.198-5.69,2.621-1.438,5.609-2.531,8.964-3.279,3.354-.747,6.898-1.27,10.63-1.57,4.266-.336,7.72-.673,10.364-1.009,2.643-.336,4.576-.85,5.798-1.542,1.222-.691,1.833-1.691,1.833-2.999v-.28c0-1.756-.445-3.232-1.333-4.429-.89-1.196-2.178-2.111-3.866-2.747-1.689-.635-3.777-.953-6.265-.953s-4.665.318-6.532.953c-1.866.636-3.399,1.486-4.599,2.551-1.2,1.065-2.044,2.27-2.533,3.616l-18.795-2.523c1.2-3.625,3.288-6.727,6.265-9.306,2.976-2.579,6.698-4.55,11.164-5.914,4.465-1.364,9.497-2.046,15.096-2.046,4.132,0,8.098.412,11.897,1.233,3.799.822,7.208,2.084,10.23,3.784,3.021,1.701,5.409,3.887,7.165,6.559ZM466.514,681.975c-.623.336-1.511.654-2.666.953-1.156.3-2.444.561-3.866.785-1.423.224-2.822.42-4.199.589-1.378.168-2.622.328-3.732.477-2.444.262-4.577.729-6.398,1.401-1.822.673-3.232,1.561-4.232,2.663-1,1.103-1.5,2.476-1.5,4.12,0,1.57.477,2.897,1.433,3.98.955,1.084,2.255,1.906,3.899,2.467,1.643.561,3.532.841,5.665.841,3.066,0,5.765-.513,8.098-1.542,2.333-1.027,4.165-2.419,5.498-4.176,1.333-1.756,2-3.718,2-5.886v-6.671ZM559.172,680.657c-3.555-2.784-8.954-4.793-16.195-6.026l-13.53-2.242c-3.422-.597-5.832-1.43-7.231-2.495-1.4-1.065-2.1-2.363-2.1-3.896,0-1.831,1.077-3.316,3.233-4.457,2.155-1.14,4.854-1.71,8.098-1.71,3.554,0,6.398.664,8.531,1.99,2.133,1.327,3.576,3.055,4.332,5.185l18.195-2.635c-.933-3.438-2.732-6.409-5.398-8.913-2.666-2.503-6.177-4.447-10.53-5.83-4.355-1.382-9.509-2.074-15.462-2.074-6.355,0-11.886.785-16.595,2.354-4.71,1.57-8.376,3.812-10.997,6.727-2.622,2.915-3.932,6.391-3.932,10.427,0,4.709,1.788,8.549,5.365,11.52,3.576,2.971,8.964,5.073,16.162,6.307l12.863,2.186c3.243.561,5.642,1.355,7.198,2.383,1.555,1.028,2.333,2.346,2.333,3.952,0,1.832-1.078,3.336-3.232,4.513-2.156,1.177-5.077,1.766-8.764,1.766-4.088,0-7.331-.719-9.73-2.158-2.4-1.438-4.089-3.597-5.065-6.475l-19.061,2.691c.844,3.887,2.743,7.213,5.699,9.979,2.954,2.766,6.765,4.877,11.43,6.335,4.665,1.458,10.019,2.186,16.062,2.186,6.575,0,12.385-.86,17.428-2.579,5.042-1.719,9.008-4.129,11.897-7.232,2.888-3.102,4.332-6.727,4.332-10.875,0-4.485-1.778-8.119-5.332-10.903ZM623.187,648.339v36.214c0,2.691-.611,4.999-1.833,6.923-1.223,1.925-2.889,3.401-4.999,4.429-2.111,1.028-4.565,1.542-7.365,1.542-4.132,0-7.388-1.093-9.764-3.279-2.377-2.186-3.566-5.204-3.566-9.054v-36.775h-20.461v39.858c0,4.859,1.055,9.054,3.166,12.585,2.11,3.532,5.099,6.251,8.964,8.157,3.865,1.906,8.375,2.859,13.53,2.859,6.265,0,11.385-1.438,15.362-4.317,3.305-2.392,5.909-5.6,7.818-9.619l.279,13.151h19.395v-62.674h-20.528ZM309.075,562.242h-98.798V142.219h98.798v420.023ZM575.55,142.219h-98.797v420.023h98.797V142.219ZM468.105,142.219h-53.811v420.023h53.811V142.219ZM371.553,142.219h-53.831v420.023h53.831V142.219Z"/>
							</svg>
						)}
				</a>

				{this.applicationName && (
					<span class="navbar__application-name">{this.applicationName}</span>
				)}
			</div>
		);
	}

	private renderLeftNavigation() {
		const isEmpty = !this.hasLeftItems && !this.hasLeftSearchBar;
		const paneClasses = [
			this.getPaneClass("left"),
			isEmpty ? "navbar__left--empty" : "",
		]
			.filter(Boolean)
			.join(" ");

		const searchClasses = [
			"navbar__search",
			"navbar__search--left",
			!this.hasLeftSearchBar ? "navbar__search--empty" : "",
		]
			.filter(Boolean)
			.join(" ");

		return (
			<div class={paneClasses}>
				<slot
					name="left-item"
					onSlotchange={(event) =>
						this.handleNavigationSlotChange(event, "left")
					}
				/>

				<div class={searchClasses}>
					<slot
						name="search-bar-left"
						onSlotchange={(event) => this.handleSearchSlotChange(event, "left")}
					/>
				</div>
			</div>
		);
	}

	private renderRightNavigation() {
		const searchClasses = [
			"navbar__search",
			"navbar__search--right",
			!this.hasRightSearchBar ? "navbar__search--empty" : "",
		]
			.filter(Boolean)
			.join(" ");

		return (
			<div class={this.getPaneClass("right")}>
				<div class={searchClasses}>
					<slot
						name="search-bar-right"
						onSlotchange={(event) =>
							this.handleSearchSlotChange(event, "right")
						}
					/>
				</div>

				<slot
					name="right-item"
					onSlotchange={(event) =>
						this.handleNavigationSlotChange(event, "right")
					}
				/>
				{this.renderMobileMenuButton()}
			</div>
		);
	}

	private renderMobileMenuButton() {
		return (
			<button
				type="button"
				class="navbar__burger"
				aria-label="Toggle mobile navigation menu"
				aria-controls="ifx-navbar-mobile-menu"
				aria-expanded={String(this.isMobileMenuOpen)}
				onClick={this.handleSidebar.bind(this)}
			>
				<span
					class={`navbar__menu-icon ${
						this.isMobileMenuOpen ? "navbar__menu-icon--hidden" : ""
					}`.trim()}
					aria-hidden="true"
				>
					<ifx-icon icon="menu-right-16"></ifx-icon>
				</span>
				<span
					class={`navbar__close-icon ${
						this.isMobileMenuOpen ? "navbar__close-icon--visible" : ""
					}`.trim()}
					aria-hidden="true"
				>
					<ifx-icon icon="cross-16"></ifx-icon>
				</span>
			</button>
		);
	}

	private renderMobileSidebar() {
		return (
			<aside
				id="ifx-navbar-mobile-menu"
				class="navbar__sidebar"
				aria-label="Mobile navigation"
			>
				<nav class="navbar__mobile-nav" aria-label="Mobile primary navigation">
					<div class="navbar__mobile-list">
						<slot name="mobile-menu-top" />
					</div>
				</nav>

				<nav
					class="navbar__mobile-bottom"
					aria-label="Mobile secondary navigation"
				>
					<slot
						name="mobile-menu-bottom"
						onSlotchange={(event) => this.handleMobileMenuBottom(event)}
					/>
				</nav>
			</aside>
		);
	}

	render() {
		const navbarClasses = [
			"navbar",
			this.fixed ? "navbar--fixed" : "",
			this.isMobileMenuOpen ? "navbar--open" : "",
		]
			.filter(Boolean)
			.join(" ");

		const containerClasses = [
			"navbar__container",
			this.searchBarIsOpen ? "navbar__container--expanded" : "",
		]
			.filter(Boolean)
			.join(" ");

		return (
			<header class={navbarClasses}>
				<div class="navbar__wrapper">
					<nav class={containerClasses} aria-label="Main navigation">
						{this.renderLogo()}
						{this.renderLeftNavigation()}
						{this.renderRightNavigation()}
					</nav>
				</div>

				{this.renderMobileSidebar()}
			</header>
		);
	}
}
