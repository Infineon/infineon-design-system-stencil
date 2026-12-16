import {
	AttachInternals,
	Component,
	Element,
	Event,
	type EventEmitter,
	h,
	Method,
	Prop,
	State,
	Watch,
} from "@stencil/core";
import { isNestedInIfxComponent } from "../../../shared/utils/dom-utils";
import { detectFramework } from "../../../shared/utils/framework-detection";
import { trackComponent } from "../../../shared/utils/tracking";
import type { Option } from "./interfaces";

function debounce(func, wait) {
	let timeout;
	return function executedFunction(...args) {
		const later = () => {
			clearTimeout(timeout);
			func(...args);
		};
		clearTimeout(timeout);
		timeout = setTimeout(later, wait);
	};
}

@Component({
	tag: "ifx-multiselect",
	styleUrl: "multiselect.scss",
	shadow: true,
	// formAssociated: true
})
export class Multiselect {
	/** Name of the multi-select field (used in forms). */
	@Prop() readonly name: string;

	/** Size of the multi-select field: `'s'` (36px) or `'m'` (40px). */
	@Prop() readonly size: "s" | "m" = "m";

	/** If true, the multi-select is disabled and not interactive. */
	@Prop({ reflect: true }) readonly disabled: boolean = false;
	/** If true, the multi-select is read-only. */
	@Prop() readonly readOnly: boolean = false;

	/** Whether at least one option must be selected. */
	@Prop() readonly required: boolean = false;

	/** If true, shows the multi-select in an error state. */
	@Prop() readonly error: boolean = false;

	/** Helper text shown below the multi-select. */
	@Prop() readonly caption: string = "";

	/** Label shown above the multi-select. */
	@Prop() readonly label: string = "";

	/** Placeholder text shown when nothing is selected. */
	@Prop() readonly placeholder: string = "";

	/** If true, shows a search box inside the dropdown. */
	@Prop() readonly showSearch: boolean = true;

	/** If true, shows a “Select all” option. */
	@Prop() readonly showSelectAll: boolean = true;

	/** If true, shows a button to clear all selections. */
	@Prop() readonly showClearButton: boolean = true;

	/** If true, shows expand/collapse controls for nested options. */
	@Prop() readonly showExpandCollapse: boolean = true;

	/** Message shown when no search results are found. */
	@Prop() readonly noResultsMessage: string = "No results found.";

	/** If true, displays the “no results” message when nothing matches. */
	@Prop() readonly showNoResultsMessage: boolean = true;

	/** Placeholder text for the search input. */
	@Prop() readonly searchPlaceholder: string = "Search";

	/** Label text for the “Select all” option. */
	@Prop() readonly selectAllLabel: string = "Select all";

	/** Label text for the “Expand all” action. */
	@Prop() readonly expandLabel: string = "Expand";

	/** Label text for the “Collapse all” action. */
	@Prop() readonly collapseLabel: string = "Collapse";

	/** ARIA label for the multi-select dropdown. */
	@Prop() readonly ariaMultiSelectLabel: string = "Multi-select dropdown";

	/** ID of element that labels the multi-select (aria-labelledby). */
	@Prop() readonly ariaMultiSelectLabelledBy: string = "";

	/** ID of element that describes the multi-select (aria-describedby). */
	@Prop() readonly ariaMultiSelectDescribedBy: string = "";

	/** ARIA label for the search input inside the dropdown. */
	@Prop() readonly ariaSearchLabel: string = "Search options";

	/** ARIA label for the “Clear all” button. */
	@Prop() readonly ariaClearLabel: string = "Clear all selections";

	/** ARIA label for the dropdown toggle button. */
	@Prop() readonly ariaToggleLabel: string = "Toggle dropdown";

	/** ARIA label for the “Select all options” control. */
	@Prop() readonly ariaSelectAllLabel: string = "Select all options";

	/** ARIA label for the “Expand all categories” control. */
	@Prop() readonly ariaExpandAllLabel: string = "Expand all categories";

	/** ARIA label for the “Collapse all categories” control. */
	@Prop() readonly ariaCollapseAllLabel: string = "Collapse all categories";

	/** Renders the dropdown in the top layer so parent clipping can't cut it off. */
	@Prop() readonly appendToBody: boolean = false;

	@State() internalError: boolean = false;
	@State() persistentSelectedOptions: Option[] = [];
	@State() dropdownOpen = false;
	@State() dropdownFlipped: boolean;
	@State() searchTerm: string = "";
	@State() visibleSelectedCount = 0;
	@State() selectedOnlyFilter = false;

	/** Fired when an option is selected in the multi-select. */
	@Event() ifxSelect!: EventEmitter;

	/** Fired when the multi-select dropdown is opened. */
	@Event() ifxOpen!: EventEmitter;

	/**
	 * Fired before selections are cleared.
	 * Call `event.preventDefault()` to cancel clearing.
	 */
	@Event({ cancelable: true }) ifxClear!: EventEmitter<void>;

	@Element() el!: HTMLIfxMultiselectElement;
	private dropdownElement!: HTMLElement;
	private resizeObserver?: ResizeObserver;
	private measurementScheduled = false;
	private menuEl?: HTMLElement;

	private isEffectivelyDisabled(): boolean {
		return this.disabled && !this.internalError;
	}

	private interactionsDisabled(): boolean {
		return this.isEffectivelyDisabled() || this.readOnly;
	}

	private dispatchDisabledState() {
		this.getAllOptionElements().forEach((option) => {
			option.dispatchEvent(
				new CustomEvent("ifx-multiselect-disabled-change", {
					detail: { disabled: this.isEffectivelyDisabled() },
				}),
			);
		});
	}

	@AttachInternals() internals!: ElementInternals;

	private getAllOptionElements(): HTMLIfxMultiselectOptionElement[] {
		return Array.from(this.el.querySelectorAll("ifx-multiselect-option"));
	}

	private getGroupElements(): HTMLIfxMultiselectGroupElement[] {
		return Array.from(this.el.querySelectorAll("ifx-multiselect-group"));
	}

	private isOptionVisible(option: HTMLIfxMultiselectOptionElement): boolean {
		return !option.shadowRoot
			?.querySelector(".option")
			?.classList.contains("search-hidden");
	}

	private positionTopLayerMenu() {
			const wrapper = this.el.shadowRoot?.querySelector(".ifx-multiselect-wrapper");
			if (!wrapper || !this.menuEl) return;
			const r = wrapper.getBoundingClientRect();
			const gap = 4;
			const s = this.menuEl.style;
			s.left = `${r.left}px`;
			s.width = `${r.width}px`;
			if (this.dropdownFlipped) {
					s.top = "auto";
					s.bottom = `${window.innerHeight - r.top + gap}px`;
			} else {
					s.bottom = "auto";
					s.top = `${r.bottom + gap}px`;
			}
		s.visibility = "visible";
	}

	private handleViewportChange = () => {
			this.positionDropdown();
			this.positionTopLayerMenu();
	};

	private addViewportListeners() {
			if (!this.appendToBody) return;
			window.addEventListener("scroll", this.handleViewportChange, true);
			window.addEventListener("resize", this.handleViewportChange);
	}

	private removeViewportListeners() {
			window.removeEventListener("scroll", this.handleViewportChange, true);
			window.removeEventListener("resize", this.handleViewportChange);
	}

	private updateGroupVisibility(searchActive: boolean) {
		this.getGroupElements().forEach((group) => {
			const hasVisibleOption = Array.from(
				group.querySelectorAll("ifx-multiselect-option"),
			).some((option) => this.isOptionVisible(option));

			if (searchActive && !hasVisibleOption) {
				group.classList.add("empty-group");
			} else {
				group.classList.remove("empty-group");
			}
		});
	}

	private getRootOptionElements(): HTMLIfxMultiselectOptionElement[] {
		return Array.from(this.el.children).flatMap((child) => {
			if (child.tagName === "IFX-MULTISELECT-OPTION") {
				return [child as HTMLIfxMultiselectOptionElement];
			}

			if (child.tagName === "IFX-MULTISELECT-GROUP") {
				return Array.from(child.children).filter(
					(groupChild): groupChild is HTMLIfxMultiselectOptionElement =>
						groupChild.tagName === "IFX-MULTISELECT-OPTION",
				);
			}

			return [];
		});
	}

	private getLeafOptionElements(): HTMLIfxMultiselectOptionElement[] {
		return this.getAllOptionElements().filter(
			(option) => option.children.length === 0,
		);
	}

	private getEnabledLeafOptionElements(): HTMLIfxMultiselectOptionElement[] {
		return this.getLeafOptionElements().filter(
			(option) =>
				!option.disabled && !option.closest("ifx-multiselect-group")?.disabled,
		);
	}

	private parseChildOptions(): Option[] {
		const options: Option[] = [];
		const childElements = this.getRootOptionElements();

		childElements.forEach((child, index) => {
			const option = this.parseOptionElement(child, index);
			if (option) {
				options.push(option);
			}
		});

		return options;
	}

	private parseOptionElement(
		element: HTMLElement,
		index: number,
	): Option | null {
		const value = element.getAttribute("value") || `option-${index}`;
		const selected = element.hasAttribute("selected");
		const disabled = element.hasAttribute("disabled");
		const indeterminate = element.hasAttribute("indeterminate");

		const option: Option = {
			value,
			selected,
			disabled,
			indeterminate,
		};

		const nestedOptions = Array.from(element.children)
			.filter((child) => child.tagName === "IFX-MULTISELECT-OPTION")
			.map((child, childIndex) =>
				this.parseOptionElement(child as HTMLElement, childIndex),
			)
			.filter((opt) => opt !== null) as Option[];

		if (nestedOptions.length > 0) {
			option.children = nestedOptions;
		}

		return option;
	}

	private loadInitialOptions() {
		this.internalError = this.error;
		const allOptions = this.parseChildOptions();
		const initiallySelected = this.collectSelectedOptions(allOptions);
		const initiallySelectedNotInState = initiallySelected.filter(
			(init) =>
				!this.persistentSelectedOptions.some((opt) => opt.value == init.value),
		);
		this.persistentSelectedOptions = [
			...this.persistentSelectedOptions,
			...initiallySelectedNotInState,
		];
	}

	private collectSelectedOptions(options: Option[]): Option[] {
		let selectedOptions: Option[] = [];

		for (const option of options) {
			if (option.selected) {
				if (option.children && option.children.length > 0) {
					selectedOptions = selectedOptions.concat(
						this.collectLeafOptions(option.children),
					);
				} else {
					if (
						!selectedOptions.some(
							(existingOption) => existingOption.value === option.value,
						)
					) {
						selectedOptions.push(option);
					}
				}
			} else {
				if (option.children && option.children.length > 0) {
					selectedOptions = selectedOptions.concat(
						this.collectSelectedOptions(option.children),
					);
				}
			}
		}

		return selectedOptions;
	}

	private collectLeafOptions(children: Option[]): Option[] {
		let leafOptions = [];

		for (const child of children) {
			if (child.children && child.children.length > 0) {
				leafOptions = leafOptions.concat(
					this.collectLeafOptions(child.children),
				);
			} else {
				leafOptions.push(child);
			}
		}
		return leafOptions;
	}

	// Set separators hidden or visible based on search state
	private setSeparatorsHidden(hidden: boolean) {
		const separators = this.el.querySelectorAll("ifx-multiselect-separator");

		separators.forEach((separator) => {
			(separator as HTMLElement).hidden = hidden;
		});
	}

	private hideSeparators(){
		this.setSeparatorsHidden(true);
	}

	private showSeparators() {
		this.setSeparatorsHidden(false);
	}

	private handleSearch = debounce((targetElement: HTMLInputElement) => {
		if (this.isEffectivelyDisabled()) return;
		const searchTerm = targetElement.value.toLowerCase();
		const isSearchActive = searchTerm !== "";

		this.selectedOnlyFilter = false;
		this.searchTerm = searchTerm;

		const wrapper = this.el.shadowRoot.querySelector(
			".ifx-multiselect-wrapper",
		);
		if (wrapper) {
			if (isSearchActive) {
				wrapper.classList.remove("active");
			} else {
				const searchField =
					this.el.shadowRoot.querySelector("ifx-search-field");
				const searchFieldHasFocus =
					searchField && searchField.matches(":focus-within");
				if (!searchFieldHasFocus) {
					wrapper.classList.add("active");
				}
			}
		}

		const optionsContainer = this.el.shadowRoot.querySelector(
			".ifx-multiselect-options",
		);
		if (optionsContainer) {
			if (isSearchActive) {
				optionsContainer.classList.add("has-search-filter");
			} else {
				optionsContainer.classList.remove("has-search-filter");
			}
		}
		
		requestAnimationFrame(() => {
			const allOptions = this.getAllOptionElements();
			allOptions.forEach((option) => {
				const searchEvent = new CustomEvent("ifx-search-filter", {
					detail: { searchTerm, isActive: isSearchActive },
				});
				option.dispatchEvent(searchEvent);
			});

			if (isSearchActive) {
				setTimeout(() => {
					const allOptions = this.getAllOptionElements();
					let visibleCount = 0;
					this.updateGroupVisibility(true);

					allOptions.forEach((option) => {
						const style = window.getComputedStyle(option);
						const rect = option.getBoundingClientRect();
						
						if (
							style.display !== "none" &&
							style.visibility !== "hidden" &&
							style.opacity !== "0" &&
							rect.height > 0
						) {
							visibleCount++;
						}
					});
					
					const optionsContainer = this.el.shadowRoot.querySelector(
						".ifx-multiselect-options",
					);
					if (optionsContainer) {
						if (visibleCount === 0) {
							optionsContainer.classList.add("show-no-results");
						} else {
							optionsContainer.classList.remove("show-no-results");
						}		
					}

					this.hideSeparators();
				}, 200);
			} else {
				this.updateGroupVisibility(false);
				const optionsContainer = this.el.shadowRoot.querySelector(
					".ifx-multiselect-options",
				);
				if (optionsContainer) {
					optionsContainer.classList.remove("show-no-results");
				}
				
				this.showSeparators();
			}
		});
	}, 150);

	private handleSearchFocus(hasFocus: boolean) {
		if (this.isEffectivelyDisabled()) return;
		const wrapper = this.el.shadowRoot.querySelector(
			".ifx-multiselect-wrapper",
		);
		if (wrapper) {
			if (hasFocus || this.searchTerm !== "") {
				wrapper.classList.remove("active");
			} else {
				wrapper.classList.add("active");
			}
		}
	}

	private positionDropdown() {
		const wrapperRect = this.el.shadowRoot
			.querySelector(".ifx-multiselect-wrapper")
			?.getBoundingClientRect();
		const spaceBelow = window.innerHeight - wrapperRect.bottom;
		const spaceAbove = wrapperRect.top;

		if (
			(spaceAbove > spaceBelow && wrapperRect.height > spaceBelow) ||
			wrapperRect.bottom > window.innerHeight
		) {
			this.dropdownFlipped = true;
		} else {
			this.dropdownFlipped = false;
		}
	}

	//private pendingSelectionUpdate = false;
	private updateSlotBasedSelections(emitEvent: boolean = false) {
		const selectedLeafOptions: Option[] = [];

		this.getLeafOptionElements().forEach((optionEl: any) => {
			const instance = optionEl["__stencil_instance"];
			if (instance?.selected) {
				selectedLeafOptions.push({
					value: instance.value,
					selected: true,
					disabled: instance.disabled,
					label: instance.getTextContent() || instance.value,
				});
			}
		});

		this.persistentSelectedOptions = selectedLeafOptions;

		if (emitEvent) {
			this.ifxSelect.emit(this.persistentSelectedOptions);
		}
	}

	private updateInitialParentStates() {
		const optionsByDepth = this.getAllOptionElements()
			.map((el) => ({
				element: el,
				instance: (el as any)["__stencil_instance"],
				depth: parseInt(el.getAttribute("data-level") || "0"),
			}))
			.filter((item) => item.instance)
			.sort((a, b) => b.depth - a.depth);

		optionsByDepth.forEach(({ instance }) => {
			if (instance.hasChildren) {
				this.updateParentState(instance);
			}
		});
	}

	private updateParentState(parentInstance: any) {
		const directChildren = Array.from(
			parentInstance.el.children as HTMLCollection,
		)
			.filter((child: Element) => child.tagName === "IFX-MULTISELECT-OPTION")
			.map((child) => (child as any)["__stencil_instance"])
			.filter((instance) => instance !== null);

		const selectedCount = directChildren.filter(
			(child) => child.selected,
		).length;
		const indeterminateCount = directChildren.filter(
			(child) => child.indeterminate,
		).length;
		const totalCount = directChildren.length;

		if (selectedCount === totalCount && indeterminateCount === 0) {
			parentInstance.selected = true;
			parentInstance.indeterminate = false;
		} else if (selectedCount === 0 && indeterminateCount === 0) {
			parentInstance.selected = false;
			parentInstance.indeterminate = false;
		} else {
			parentInstance.selected = false;
			parentInstance.indeterminate = true;
		}
	}

	async componentDidLoad() {
		this.dispatchDisabledState();
		if (!isNestedInIfxComponent(this.el)) {
			const framework = detectFramework();
			trackComponent("ifx-multiselect", await framework);
		}
		setTimeout(() => {
			this.positionDropdown();
		}, 500);

		this.el.addEventListener("ifx-option-changed", (event: CustomEvent) => {
			const optionInstance = (event.target as any)?.__stencil_instance;
			if (optionInstance && !optionInstance.hasChildren) {
				this.updateSlotBasedSelections(true);
				if (this.selectedOnlyFilter) {
					this.applySelectedOptionsFilter();
				}
			}
		});

		setTimeout(() => {
			this.updateSlotBasedSelections(false);
			this.updateInitialParentStates();
		}, 100);

		if (typeof ResizeObserver !== "undefined") {
			this.resizeObserver = new ResizeObserver(() =>
				this.scheduleSelectedOptionsMeasurement(),
			);
			const input = this.el.shadowRoot?.querySelector(
				".ifx-multiselect-input",
			) as HTMLElement;
			if (input) {
				this.resizeObserver.observe(input);
			}
		}
	}

	componentDidRender() {
			this.scheduleSelectedOptionsMeasurement(); // multiselect only
			if (!this.appendToBody || !this.dropdownOpen || !this.menuEl) return;
			this.positionTopLayerMenu();
			if (
					typeof this.menuEl.showPopover === "function" &&
					!this.menuEl.matches(":popover-open")
			) {
					this.menuEl.setAttribute("popover", "manual");
					this.menuEl.showPopover();
			}
	}

	disconnectedCallback() {
			this.resizeObserver?.disconnect();
			document.removeEventListener("click", this.handleDocumentClick);
			this.removeViewportListeners();
	}

	componentWillLoad() {
		this.loadInitialOptions();
	}

	private syncDisabledState() {
		if (this.isEffectivelyDisabled()) {
			const wasOpen = this.dropdownOpen;
			this.dropdownOpen = false;
			document.removeEventListener("click", this.handleDocumentClick);
			this.removeViewportListeners();
			this.resetSearch();
			if (wasOpen) this.ifxOpen.emit(false);
		}
		this.dispatchDisabledState();
	}

	@Watch("disabled")
	handleDisabledChange() {
		this.syncDisabledState();
	}

	@Watch("error")
	updateInternalError() {
		this.internalError = this.error;
		this.syncDisabledState();
	}

	@Watch("persistentSelectedOptions")
	onSelectionChange(newValue: Option[], _: Option[]) {
		const formData = new FormData();
		newValue.forEach((option) => formData.append(this.name, option.value));
		//this.internals.setFormValue(formData);
	}
	private collapseAll() {
		if (this.isEffectivelyDisabled()) return;
		this.getAllOptionElements().forEach((optionEl: any) => {
			const instance = optionEl["__stencil_instance"];
			if (instance && instance.hasChildren) {
				instance.isExpanded = false;
			}
		});
	}

	private expandAll() {
		if (this.isEffectivelyDisabled()) return;
		this.getAllOptionElements().forEach((optionEl: any) => {
			const instance = optionEl["__stencil_instance"];
			if (instance && instance.hasChildren) {
				instance.isExpanded = true;
			}
		});
	}

	private selectAll() {
		if (this.isEffectivelyDisabled()) return;
		this.resetSearch();
		this.expandAll();

		this.getEnabledLeafOptionElements().forEach((optionEl: any) => {
			const instance = optionEl["__stencil_instance"];
			if (instance) {
				instance.selected = true;
			}
		});

		setTimeout(() => {
			this.updateInitialParentStates();
			this.updateSlotBasedSelections(false);
			this.ifxSelect.emit(this.persistentSelectedOptions);
		}, 0);
	}

	/** Clears all selected options in the multi-select and resets their state. */
	@Method()
	async clearSelection() {
		if (this.isEffectivelyDisabled()) return;
		this.getAllOptionElements().forEach((optionEl: any) => {
			const instance = optionEl["__stencil_instance"];
			if (instance) {
				instance.selected = false;
				instance.indeterminate = false;
				if (instance.hasChildren) {
					instance.isExpanded = false;
				}
			}
		});

		this.persistentSelectedOptions = [];
		if (this.selectedOnlyFilter) {
				this.applySelectedOptionsFilter();
		}
		setTimeout(() => {
				this.updateInitialParentStates();
				this.updateSlotBasedSelections(false);
				if (this.selectedOnlyFilter) {
						this.applySelectedOptionsFilter();
				}
				this.ifxSelect.emit(this.persistentSelectedOptions);
		}, 0);
	}

	private handleDocumentClick = (event: Event) => {
		const path = event.composedPath();
		if (!path.includes(this.dropdownElement)) {
			this.dropdownOpen = false;
			this.removeViewportListeners();
			document.removeEventListener("click", this.handleDocumentClick);
			this.resetSearch();
			this.ifxOpen.emit(this.dropdownOpen);
		}
	};

	private toggleDropdown() {
		if (this.interactionsDisabled()) return;
		this.dropdownOpen = !this.dropdownOpen;
		setTimeout(() => {
			if (this.dropdownOpen) {
				document.addEventListener("click", this.handleDocumentClick);
				this.addViewportListeners();
			} else {
				this.removeViewportListeners();
				this.resetSearch();
			}
			this.ifxOpen.emit(this.dropdownOpen);
		}, 0);
	}

	private resetSearch() {
		this.selectedOnlyFilter = false;
		this.searchTerm = "";

		const searchField = this.el.shadowRoot.querySelector(
			"ifx-search-field",
		) as any;
		if (searchField) {
			searchField.value = "";
		}

		const optionsContainer = this.el.shadowRoot.querySelector(
			".ifx-multiselect-options",
		);
		if (optionsContainer) {
			optionsContainer.classList.remove("has-search-filter");
		}

		const allOptions = this.getAllOptionElements();
		allOptions.forEach((option) => {
			const searchEvent = new CustomEvent("ifx-search-filter", {
				detail: { searchTerm: "", isActive: false },
			});
			option.dispatchEvent(searchEvent);
		});
		this.updateGroupVisibility(false);
		this.showSeparators();
	}

	private applySelectedOptionsFilter() {
		this.getAllOptionElements().forEach((option) => {
			option.dispatchEvent(
				new CustomEvent("ifx-selected-filter", {
					detail: { isActive: this.selectedOnlyFilter },
				}),
			);
		});
		const filterIsActive = this.selectedOnlyFilter;
		requestAnimationFrame(() => {
			requestAnimationFrame(() => {
				if (this.selectedOnlyFilter === filterIsActive) {
					this.updateGroupVisibility(filterIsActive);
				}
			});
		});
	}

	private handleSelectedIndicatorClick = (event: Event) => {
		if (this.isEffectivelyDisabled()) return;
		event.stopPropagation();
		if (this.dropdownOpen && this.selectedOnlyFilter) {
			this.toggleDropdown();
			return;
		}
		this.selectedOnlyFilter = true;
		this.searchTerm = "";

		const searchField = this.el.shadowRoot.querySelector(
			"ifx-search-field",
		) as any;
		if (searchField) {
			searchField.value = "";
		}

		const optionsContainer = this.el.shadowRoot.querySelector(
			".ifx-multiselect-options",
		);
		optionsContainer?.classList.remove("has-search-filter", "show-no-results");

		this.applySelectedOptionsFilter();
		if (!this.dropdownOpen) {
				this.positionDropdown();
				this.toggleDropdown();
		}
	};

	private handleSelectedIndicatorKeyDown = (event: KeyboardEvent) => {
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			this.handleSelectedIndicatorClick(event);
		}
	};

	private clearEnabledSelection() {
		if (this.isEffectivelyDisabled()) return;
		this.getEnabledLeafOptionElements().forEach((optionEl: any) => {
			const instance = optionEl["__stencil_instance"];
			if (instance) {
				instance.selected = false;
				instance.indeterminate = false;
			}
		});

		setTimeout(() => {
			this.updateInitialParentStates();
			this.updateSlotBasedSelections(false);
			this.ifxSelect.emit(this.persistentSelectedOptions);
		}, 0);
	}

	private handleWrapperClick(event: MouseEvent) {
		if (this.isEffectivelyDisabled()) return;
		this.positionDropdown();

		if (event.currentTarget === event.target) {
			this.toggleDropdown();
		}
	}

	private handleClearButtonClick = (event: MouseEvent) => {
		if (this.interactionsDisabled()) return;
		event.stopPropagation();

		const clearEvent = this.ifxClear.emit();
		if (!clearEvent.defaultPrevented) {
			this.clearSelection();
		}
	};

	private handleKeyDown(event: KeyboardEvent) {
		if (this.readOnly || this.isEffectivelyDisabled()) return;
		if (
			event
				.composedPath()
				.some((target) => (target as HTMLElement).tagName === "BUTTON")
		) {
			return;
		}

		// If dropdown is closed, only allow opening
		if (!this.dropdownOpen) {
			switch (event.code) {
				case "Enter":
				case "Space":
				case "ArrowDown":
					event.preventDefault();
					this.toggleDropdown();
					break;
			}
			return;
		}

		// Dropdown is open - handle navigation and controls
		switch (event.code) {
			case "Escape":
				event.preventDefault();
				this.toggleDropdown();
				break;
			case "Enter":
			case "Space": {
				// Don't close dropdown when pressing space/enter in controls area
				const target = event.target as HTMLElement;
				if (!target.closest(".ifx-multiselect-dropdown-functions")) {
					event.preventDefault();
					this.toggleDropdown();
				}
				break;
			}
			case "ArrowDown":
			case "ArrowUp":
				// Focus first/last option for navigation
				event.preventDefault();
				this.focusFirstOption();
				break;
		}
	}

	private focusFirstOption() {
		const firstOption = this.el.querySelector(
			"ifx-multiselect-option:not(.search-hidden)",
		);
		if (firstOption) {
			const labelElement = firstOption.shadowRoot?.querySelector(
				".option-label",
			) as HTMLElement;
			labelElement?.focus();
		}
	}

	private renderSelectAll() {
		const enabledLeafOptions = this.getEnabledLeafOptionElements();

		const allSelected =
			enabledLeafOptions.length > 0 &&
			enabledLeafOptions.every((option) => option.selected);

		const toggleSelectAll = (event?: Event) => {
			if (this.isEffectivelyDisabled()) return;
			if (event) {
				event.preventDefault();
				event.stopPropagation();
			}

			if (allSelected) {
				this.clearEnabledSelection();
			} else {
				this.selectAll();
			}
		};

		return (
			<div
				class={`select-all-wrapper ${this.isEffectivelyDisabled() ? "disabled" : ""}`}
			>
				<ifx-checkbox
					id="selectAll"
					checked={allSelected}
					size="s"
					disabled={this.isEffectivelyDisabled()}
					aria-label={this.ariaSelectAllLabel}
					onClick={toggleSelectAll}
					onKeyDown={(e) => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault();
							e.stopPropagation();
							toggleSelectAll(e);
						}
					}}
				>
					{this.selectAllLabel}
				</ifx-checkbox>
			</div>
		);
	}

	private renderNoResultsMessage() {
		return (
			<div class="ifx-multiselect-no-results">
				<div class="no-results-content">
					<span class="no-results-text">{this.noResultsMessage}</span>
				</div>
			</div>
		);
	}

	private removeSelection(optionToRemove: Option, event: MouseEvent) {
		if (this.isEffectivelyDisabled()) return;
		event.stopPropagation();

		const optionElement = Array.from(
			this.el.querySelectorAll("ifx-multiselect-option"),
		).find((optionEl: any) => {
			const instance = optionEl["__stencil_instance"];
			return instance && instance.value === optionToRemove.value;
		}) as any;

		if (optionElement?.["__stencil_instance"]) {
			optionElement["__stencil_instance"].selected = false;
		}

		this.persistentSelectedOptions = this.persistentSelectedOptions.filter(
			(option) => option.value !== optionToRemove.value,
		);
		this.updateInitialParentStates();
		if (this.selectedOnlyFilter) {
			this.applySelectedOptionsFilter();
		}
		this.ifxSelect.emit(this.persistentSelectedOptions);
	}

	private measureSelectedOptions() {
		const input = this.el.shadowRoot?.querySelector(
			".ifx-multiselect-input",
		) as HTMLElement;
		const measurement = this.el.shadowRoot?.querySelector(
			".ifx-multiselect-measurement",
		) as HTMLElement;

		if (!input || !measurement || this.persistentSelectedOptions.length === 0) {
			if (this.visibleSelectedCount !== 0) {
				this.visibleSelectedCount = 0;
			}
			return;
		}

		const measuredChips = Array.from(
			measurement.querySelectorAll<HTMLElement>(".ifx-multiselect-chip"),
		);
		const measuredIndicators = Array.from(
			measurement.querySelectorAll<HTMLElement>(".ifx-multiselect-indicator"),
		);
		const gap = Number.parseFloat(getComputedStyle(input).columnGap) || 0;
		const availableWidth = input.clientWidth;
		let visibleCount = 0;

		for (let count = measuredChips.length; count >= 0; count -= 1) {
			const chipsWidth = measuredChips
				.slice(0, count)
				.reduce((total, chip) => total + chip.offsetWidth, 0);
			const hiddenCount = measuredChips.length - count;
			const indicator =
				hiddenCount > 0 ? measuredIndicators[hiddenCount - 1] : null;
			const indicatorWidth = indicator?.offsetWidth || 0;
			const itemCount = count + (indicator ? 1 : 0);
			const contentWidth =
				chipsWidth + indicatorWidth + Math.max(0, itemCount - 1) * gap;

			if (contentWidth <= availableWidth) {
				visibleCount = count;
				break;
			}
		}

		if (this.visibleSelectedCount !== visibleCount) {
			this.visibleSelectedCount = visibleCount;
		}
	}

	private scheduleSelectedOptionsMeasurement = () => {
		if (this.measurementScheduled) return;
		this.measurementScheduled = true;
		requestAnimationFrame(() => {
			this.measurementScheduled = false;
			this.measureSelectedOptions();
		});
	};

	private renderDisabledSelectedChip(option: Option, key: string) {
		const label = (option as any).label || option.value;
		return (
			<ifx-chip
				class="ifx-multiselect-chip"
				key={key}
				size="medium"
				value={[label]}
				variant="multi"
				theme="outlined"
				placeholder=""
				disabled={this.isEffectivelyDisabled()}
			/>
		);
	}

	private renderSelectedOptions() {
		const visibleOptions = this.persistentSelectedOptions.slice(
			0,
			this.visibleSelectedCount,
		);
		const hiddenOptionsCount =
			this.persistentSelectedOptions.length - visibleOptions.length;
		const hiddenOptionsLabel = hiddenOptionsCount === 1 ? "option" : "options";

		return [
			...visibleOptions.map((option) => {
				const label = (option as any).label || option.value;
				if (this.isEffectivelyDisabled()) {
					return this.renderDisabledSelectedChip(option, option.value);
				}
				return (
					<span class="ifx-multiselect-chip"
						key={option.value}
						role="group"
						aria-label={label}
						tabIndex={this.interactionsDisabled() ? -1 : 0}
					>
						<span class="ifx-multiselect-chip-label">{label}</span>
						<button
							type="button"
							class="ifx-multiselect-chip-remove"
							tabIndex={this.interactionsDisabled() ? -1 : 0}
							disabled={this.isEffectivelyDisabled()}
							aria-label={`Remove ${label}`}
							onClick={
								this.isEffectivelyDisabled()
									? undefined
									: (event) => this.removeSelection(option, event)
							}
						>
							<ifx-icon icon="cross16"></ifx-icon>
						</button>
					</span>
				);
			}),
			hiddenOptionsCount > 0 && (
				<span
					class={`ifx-multiselect-indicator ${this.isEffectivelyDisabled() ? "disabled" : ""}`}
					aria-label={`Show ${hiddenOptionsCount} more selected ${hiddenOptionsLabel}`}
					role="button"
					tabIndex={this.isEffectivelyDisabled() ? -1 : 0}
					aria-disabled={this.isEffectivelyDisabled() ? "true" : undefined}
					onClick={this.handleSelectedIndicatorClick}
					onKeyDown={
						this.isEffectivelyDisabled()
							? undefined
							: this.handleSelectedIndicatorKeyDown
					}
				>
					+{hiddenOptionsCount}
				</span>
			),
		];
	}

	private renderSelectedOptionsMeasurement() {
		return (
			<div class="ifx-multiselect-measurement" aria-hidden="true">
				{this.persistentSelectedOptions.map((option) => {
					const label = (option as any).label || option.value;
					if (this.isEffectivelyDisabled()) {
						return this.renderDisabledSelectedChip(option, option.value);
					}
					return (
						<span class="ifx-multiselect-chip" key={option.value}>
							<span class="ifx-multiselect-chip-label">{label}</span>
							<span class="ifx-multiselect-chip-remove">
								<ifx-icon icon="cross16"></ifx-icon>
							</span>
						</span>
					);
				})}
				{this.persistentSelectedOptions.map((_, index) => {
					const hiddenCount = index + 1;
					return (
						<span
							class="ifx-multiselect-indicator"
							key={`indicator-${hiddenCount}`}
						>
							+{hiddenCount}
						</span>
					);
				})}
			</div>
		);
	}

	render() {
		const hasSelections = this.persistentSelectedOptions.length > 0;
		const sizeClass = this.size === "s" ? "small-select" : "medium-select";
		const stateClass = this.readOnly
			? "readOnly"
			: this.internalError
				? "error"
				: this.isEffectivelyDisabled()
					? "disabled"
					: "";

		let isFlatMultiselect = false;
		const allOptionElements = this.getAllOptionElements();
		if (allOptionElements.length > 0) {
			isFlatMultiselect = allOptionElements.every(
				(option) => option.children.length === 0,
			);
		}

		return (
			<div
				class={`ifx-multiselect-container ${sizeClass} ${stateClass}`}
				ref={(el) => (this.dropdownElement = el as HTMLElement)}
			>
				{
					<div class="ifx-label-wrapper">
						{this.label && (
							<span class="wrapper-label">
								<span>{this.label}</span>
								{this.required && (
									<span
										class={`required ${!this.readOnly && this.internalError ? "error" : ""}`}
									>
										*
									</span>
								)}
							</span>
						)}
					</div>
				}
				<div
					class={`ifx-multiselect-wrapper
        ${this.dropdownOpen ? "active" : ""}
        ${this.dropdownFlipped ? "is-flipped" : ""}
	${stateClass}`}
					role="combobox"
					aria-label={this.ariaMultiSelectLabel}
					aria-labelledby={this.ariaMultiSelectLabelledBy || undefined}
					aria-describedby={this.ariaMultiSelectDescribedBy || undefined}
					aria-expanded={this.dropdownOpen}
					aria-haspopup="listbox"
					aria-disabled={
						!this.readOnly && this.isEffectivelyDisabled() ? "true" : undefined
					}
					tabindex={this.interactionsDisabled() ? undefined : 0}
					onClick={
						this.interactionsDisabled()
							? undefined
							: (event) => this.handleWrapperClick(event)
					}
					onKeyDown={
						this.interactionsDisabled()
							? undefined
							: (event) => this.handleKeyDown(event)
					}
				>
					<div
						class={`ifx-multiselect-input
		  chips
          ${hasSelections ? "" : "placeholder"}
          `}
						onClick={
							this.interactionsDisabled()
								? undefined
								: () => this.toggleDropdown()
						}
					>
						{hasSelections ? this.renderSelectedOptions() : this.placeholder}
						{hasSelections && this.renderSelectedOptionsMeasurement()}
					</div>
					{this.dropdownOpen && (
						<div
									class={`ifx-multiselect-dropdown-menu ${this.appendToBody ? "ifx-multiselect-dropdown-menu--top-layer" : ""}`}
									ref={(el) => (this.menuEl = el as HTMLElement)}
							>
							{(this.showSearch ||
								this.showSelectAll ||
								(this.showExpandCollapse && !isFlatMultiselect)) && (
								<div
									class="ifx-multiselect-dropdown-functions"
									onClick={(e) => e.stopPropagation()}
								>
									{this.showSearch && (
										<div class="ifx-multiselect-dropdown-search">
											<ifx-search-field
												class="search-input"
												placeholder={this.searchPlaceholder}
												size="s"
												show-delete-icon="true"
												aria-label={this.ariaSearchLabel}
												disabled={this.interactionsDisabled()}
												onKeyDown={(e) => {
													e.stopPropagation();
												}}
												onIfxInput={(event) => this.handleSearch(event.target)}
												onFocus={() => this.handleSearchFocus(true)}
												onBlur={() => this.handleSearchFocus(false)}
											></ifx-search-field>
										</div>
									)}

									<div class="ifx-multiselect-dropdown-controls">
										{this.showSelectAll && this.renderSelectAll()}
										{this.showExpandCollapse && !isFlatMultiselect && (
											<div class="expand-collapse-controls">
												<span
													class="control-item"
													role="button"
													tabIndex={this.interactionsDisabled() ? -1 : 0}
													aria-label={this.ariaExpandAllLabel}
													aria-disabled={
														this.interactionsDisabled() ? "true" : undefined
													}
													onClick={(e) => {
														if (this.interactionsDisabled()) return;
														e.stopPropagation();
														this.expandAll();
													}}
													onKeyDown={(e) => {
														if (e.key === "Enter" || e.key === " ") {
															if (this.interactionsDisabled()) return;
															e.preventDefault();
															e.stopPropagation();
															this.expandAll();
														}
													}}
												>
													{this.expandLabel}
												</span>
												<span
													class="control-item"
													role="button"
													tabIndex={this.interactionsDisabled() ? -1 : 0}
													aria-label={this.ariaCollapseAllLabel}
													aria-disabled={
														this.interactionsDisabled() ? "true" : undefined
													}
													onClick={(e) => {
														if (this.interactionsDisabled()) return;
														e.stopPropagation();
														this.collapseAll();
													}}
													onKeyDown={(e) => {
														if (e.key === "Enter" || e.key === " ") {
															if (this.interactionsDisabled()) return;
															e.preventDefault();
															e.stopPropagation();
															this.collapseAll();
														}
													}}
												>
													{this.collapseLabel}
												</span>
											</div>
										)}
									</div>
								</div>
							)}

							<div
								class="ifx-multiselect-options"
								role="listbox"
								aria-multiselectable="true"
							>
								<slot />
								{this.searchTerm &&
									this.showNoResultsMessage &&
									this.renderNoResultsMessage()}
							</div>
						</div>
					)}
					<div class="ifx-multiselect-icon-container">
						{/* Clear Button - will show only if there's a selection */}
						{this.persistentSelectedOptions.length > 0 &&
							!this.isEffectivelyDisabled() && (
							<button
								type="button"
								class={`ifx-clear-button ${!this.showClearButton ? "hide" : ""}`}
								tabIndex={this.interactionsDisabled() ? -1 : 0}
								aria-label="Clear selection"
								disabled={this.interactionsDisabled()}
								onClick={this.handleClearButtonClick}
							>
								<ifx-icon icon="cRemove16"></ifx-icon>
							</button>
						)}
						<button
							type="button"
							class="icon-wrapper-up"
							aria-label={this.ariaToggleLabel}
							tabIndex={this.interactionsDisabled()
									? -1
									: 0}
							disabled={this.interactionsDisabled()}
							onClick={() => this.toggleDropdown()}
						>
							<ifx-icon key="icon-up" icon="chevron-up-16"></ifx-icon>
						</button>
						<button
							type="button"
							class="icon-wrapper-down"
							aria-label={this.ariaToggleLabel}
							tabIndex={this.interactionsDisabled()
									? -1
									: 0}
							disabled={this.interactionsDisabled()}
							onClick={() => this.toggleDropdown()}
						>
							<ifx-icon key="icon-down" icon="chevron-down-16"></ifx-icon>
						</button>
						</div>
					</div>
				{this.caption && (
					<div class={`multi__select-caption ${stateClass}`}>
						{this.caption}
					</div>
				)}
			</div>
		);
	}
}
