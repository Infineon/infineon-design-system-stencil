import { newSpecPage } from "jest-stencil-runner";
import { Chip } from "./chip";
import { ChipItem } from "./chip-item/chip-item";

// Create mock components
const MockInfineonIconStencil = () => {
  const el = document.createElement("mock-infineon-icon");
  el.textContent = "Mock Infineon Icon";
  return el;
};

const MockInfineonIndicator = () => {
  const el = document.createElement("mock-infineon-indicator");
  el.setAttribute("variant", "number");
  el.setAttribute("number", "0");
  return el;
};

describe("ifx-chip", () => {
  // Basic rendering tests
  it("should render with default props", async () => {
    const { root } = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select an option"></ifx-chip>`,
    });

    expect(root).toEqualHtml(`
<ifx-chip placeholder="Select an option">
  <template shadowrootmode="open">
    <div class="chip" part="chip">
      <button class="chip__wrapper chip__wrapper--action chip__wrapper--medium chip__wrapper--single outlined" part="label-wrapper" tabindex="0" type="button">
        <span class="wrapper__label" part="label">
          Select an option
        </span>
      </button>
    </div>
  </template>
</ifx-chip>
`);
  });

  it("renders a native anchor when href is set", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip
              placeholder="Visit Infineon"
              variant="action"
              href="https://www.infineon.com/"
              target="_top"
              value="selected"
            >
              <ifx-chip-item value="option1">Option 1</ifx-chip-item>
            </ifx-chip>`,
    });
    const root = page.root!;
    const shadowRoot = root.shadowRoot!;
    const anchor = shadowRoot.querySelector<HTMLAnchorElement>("a")!;

    expect(anchor.getAttribute("href")).toBe("https://www.infineon.com/");
    expect(anchor.getAttribute("target")).toBe("_top");
    expect(shadowRoot.querySelector("button")).toBeNull();
    expect(shadowRoot.querySelector(".wrapper__open-button")).toBeNull();
    expect(shadowRoot.querySelector(".chip__dropdown")).toBeNull();
    expect(shadowRoot.querySelector("ifx-chip-item")).toBeNull();
    expect(page.rootInstance.selectedOptions).toEqual([]);
  });

  it("ignores href for the single variant when chip items are present", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Choose an option" href="https://www.infineon.com/">
               <ifx-chip-item value="option1">Option 1</ifx-chip-item>
             </ifx-chip>`,
    });
    const shadowRoot = page.root!.shadowRoot!;

    expect(shadowRoot.querySelector("a")).toBeNull();
    const wrapper = shadowRoot.querySelector<HTMLElement>(".chip__wrapper")!;
    wrapper.click();
    await page.waitForChanges();

    expect(shadowRoot.querySelector(".chip__dropdown")).not.toBeNull();
  });

  it("renders an action button when href is present but empty", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Run action" variant="action" href="" value="selected">
               <ifx-chip-item value="option1">Option 1</ifx-chip-item>
             </ifx-chip>`,
    });
    const root = page.root!;
    const shadowRoot = root.shadowRoot!;
    const button = shadowRoot.querySelector<HTMLButtonElement>("button")!;
    const clickSpy = jest.fn();
    const ifxChangeSpy = jest.fn();
    root.addEventListener("click", clickSpy);
    root.addEventListener("ifxChange", ifxChangeSpy);

    expect(button.type).toBe("button");
    expect(button.textContent.trim()).toBe("Run action");
    expect(shadowRoot.querySelector("a")).toBeNull();
    expect(shadowRoot.querySelector(".wrapper__open-button")).toBeNull();
    expect(shadowRoot.querySelector(".chip__dropdown")).toBeNull();
    expect(shadowRoot.querySelector("ifx-chip-item")).toBeNull();
    expect(page.rootInstance.selectedOptions).toEqual([]);

    button.click();
    await page.waitForChanges();

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(ifxChangeSpy).not.toHaveBeenCalled();
  });

  it("renders the action variant as a button without a dropdown", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip action-label="Run action" variant="action"></ifx-chip>`,
    });
    const shadowRoot = page.root!.shadowRoot!;

    expect(shadowRoot.querySelector("button")?.textContent?.trim()).toBe("Run action");
    expect(shadowRoot.querySelector("a")).toBeNull();
    expect(shadowRoot.querySelector(".wrapper__open-button")).toBeNull();
    expect(shadowRoot.querySelector(".chip__dropdown")).toBeNull();
  });

  it("uses action-label, taking precedence over placeholder, as the displayed text for the action variant", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Ignored placeholder" action-label="Run action" variant="action"></ifx-chip>`,
    });
    const shadowRoot = page.root!.shadowRoot!;

    expect(shadowRoot.querySelector("button")?.textContent?.trim()).toBe("Run action");
  });

  it("falls back to placeholder for the action variant when action-label is not set", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Run action" variant="action"></ifx-chip>`,
    });
    const shadowRoot = page.root!.shadowRoot!;

    expect(shadowRoot.querySelector("button")?.textContent?.trim()).toBe("Run action");
  });

  it("uses action-label as the displayed text for an action variant chip rendered as a link", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip action-label="Visit Infineon" variant="action" href="https://www.infineon.com/"></ifx-chip>`,
    });
    const shadowRoot = page.root!.shadowRoot!;

    expect(shadowRoot.querySelector("a")?.textContent?.trim()).toBe("Visit Infineon");
  });

  it("does not toggle selection for an action chip unless selectable is enabled", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip action-label="Run action" variant="action"></ifx-chip>`,
    });
    const button = page.root!.shadowRoot!.querySelector<HTMLButtonElement>("button")!;

    expect(page.rootInstance.selectable).toBe(false);
    button.click();
    await page.waitForChanges();

    expect(page.rootInstance.selected).toBe(false);
  });

  it("does not enable selection when selectable is false", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Run action" variant="action" selectable="false"></ifx-chip>`,
    });
    const button = page.root!.shadowRoot!.querySelector<HTMLButtonElement>("button")!;

    button.click();
    await page.waitForChanges();

    expect(page.rootInstance.selected).toBe(false);
    expect(button.getAttribute("aria-pressed")).toBeNull();
  });

  it("toggles selection when selectable is explicitly true", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Run action" variant="action" selectable="true"></ifx-chip>`,
    });
    const button = page.root!.shadowRoot!.querySelector<HTMLButtonElement>("button")!;

    button.click();
    await page.waitForChanges();

    expect(page.rootInstance.selected).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });

  it("enables selection when selectable is an empty boolean attribute", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Run action" variant="action" selectable=""></ifx-chip>`,
    });
    const button = page.root!.shadowRoot!.querySelector<HTMLButtonElement>("button")!;

    button.click();
    await page.waitForChanges();

    expect(page.rootInstance.selected).toBe(true);
    expect(button.getAttribute("aria-pressed")).toBe("true");
  });

  it("does not activate a selectable action chip when read-only", async () => {
    const page = await newSpecPage({
      components: [Chip, ChipItem, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Run action" variant="action" read-only="true" selectable="true"></ifx-chip>`,
    });
    const button = page.root!.shadowRoot!.querySelector<HTMLButtonElement>("button")!;
    const clickSpy = jest.fn();
    page.root!.addEventListener("ifxClick", clickSpy);

    expect(button.hasAttribute("disabled")).toBe(false);
    expect(button.getAttribute("tabindex")).toBe("0");
    expect(button.getAttribute("aria-disabled")).toBe("true");
    button.click();
    button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await page.waitForChanges();

    expect(page.rootInstance.selected).toBe(false);
    expect(clickSpy).not.toHaveBeenCalled();
  });

  it("adds safe rel values for blank action targets", async () => {
    const page = await newSpecPage({
      components: [Chip, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Visit Infineon" variant="action" href="https://www.infineon.com/" target="_blank"></ifx-chip>`,
    });

    expect(
      page.root!.shadowRoot!.querySelector<HTMLAnchorElement>("a")!.getAttribute("rel"),
    ).toBe("noopener noreferrer");
  });

  it("should render with small size", async () => {
    const { root } = await newSpecPage({
      components: [Chip, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Select an option" size="small"></ifx-chip>`,
    });

    const wrapper = root.shadowRoot.querySelector(".chip__wrapper");
    expect(wrapper.classList.contains("chip__wrapper--small")).toBe(true);
  });

  it("should render with multi variant", async () => {
    const { root } = await newSpecPage({
      components: [Chip, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Select an option" variant="multi"></ifx-chip>`,
    });

    const wrapper = root.shadowRoot.querySelector(".chip__wrapper");
    expect(wrapper.classList.contains("chip__wrapper--multi")).toBe(true);
  });

  it("should render in readOnly mode", async () => {
    const { root } = await newSpecPage({
      components: [Chip, MockInfineonIconStencil, MockInfineonIndicator],
      html: `<ifx-chip placeholder="Select an option" read-only="true"><ifx-chip-item value="option1">Option 1</ifx-chip-item></ifx-chip>`,
    });

    const wrapper = root.shadowRoot.querySelector(".chip__wrapper");
    expect(wrapper.getAttribute("aria-readonly")).toBe("true");
    // No click handler should be attached
    expect(wrapper.getAttribute("onClick")).toBeNull();
  });

  it("should render with pre-selected values from string value", async () => {
    const page = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select an option" value="option1"><ifx-chip-item value="option1">Option 1</ifx-chip-item></ifx-chip>`,
    });

    const chip = page.rootInstance;
    expect(chip.selectedOptions.length).toBe(1);
    expect(chip.selectedOptions[0].value).toBe("option1");

    const wrapper = page.root.shadowRoot.querySelector(".chip__wrapper");
    expect(wrapper.classList.contains("chip__wrapper--selected")).toBe(true);
  });

  it("should render with pre-selected values from array", async () => {
    const page = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select options" variant="multi"><ifx-chip-item value="option1">Option 1</ifx-chip-item><ifx-chip-item value="option2">Option 2</ifx-chip-item></ifx-chip>`,
    });

    // Set value prop programmatically
    page.root.value = ["option1", "option2"];
    await page.waitForChanges();

    const chip = page.rootInstance;
    expect(chip.selectedOptions.length).toBe(2);
    expect(chip.selectedOptions[0].value).toBe("option1");
    expect(chip.selectedOptions[1].value).toBe("option2");

    const wrapper = page.root.shadowRoot.querySelector(".chip__wrapper");
    expect(wrapper.classList.contains("chip__wrapper--selected")).toBe(true);
  });

  // Dropdown functionality tests
  it("should open dropdown when clicked", async () => {
    const page = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select an option">
               <ifx-chip-item value="option1">Option 1</ifx-chip-item>
             </ifx-chip>`,
    });

    const wrapper = page.root.shadowRoot.querySelector(
      ".chip__wrapper",
    ) as HTMLElement;

    // Dropdown should be closed initially
    expect(page.root.shadowRoot.querySelector(".chip__dropdown")).toBeNull();

    // Click to open
    wrapper.click();
    await page.waitForChanges();

    // Dropdown should be open
    const dropdown = page.root.shadowRoot.querySelector(".chip__dropdown");
    expect(dropdown).not.toBeNull();
    expect(wrapper.classList.contains("chip__wrapper--opened")).toBe(true);
    expect(wrapper.getAttribute("aria-expanded")).toBe("true");
  });

  it("should not open dropdown when readOnly", async () => {
    const page = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select an option" read-only="true">
               <ifx-chip-item value="option1">Option 1</ifx-chip-item>
             </ifx-chip>`,
    });

    const wrapper = page.root.shadowRoot.querySelector(
      ".chip__wrapper",
    ) as HTMLElement;

    // Click attempt
    wrapper.click();
    await page.waitForChanges();

    // Dropdown should still be closed
    expect(page.root.shadowRoot.querySelector(".chip__dropdown")).toBeNull();
  });

  it("should handle selection in single variant", async () => {
    const page = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select an option">
             <ifx-chip-item value="option1">Option 1</ifx-chip-item>
           </ifx-chip>`,
    });

    // Mock the chipItem selection behavior
    const chip = page.rootInstance;

    // Simulate chip item selection with value and matching label
    chip.updateSelectedOptions(
      new CustomEvent("ifxChipItemSelect", {
        detail: {
          value: "option1", // Value should be option1
          label: "Option 1", // Label should be Option 1
          selected: true,
          key: 0,
          emitIfxChange: true,
        },
      }),
    );

    await page.waitForChanges();

    // Check selected options
    expect(chip.selectedOptions.length).toBe(1);
    expect(chip.selectedOptions[0].value).toBe("option1");
  });

  it("should handle multiple selections in multi variant", async () => {
    const page = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select options" variant="multi">
               <ifx-chip-item value="option1">Option 1</ifx-chip-item>
               <ifx-chip-item value="option2">Option 2</ifx-chip-item>
               <ifx-chip-item value="option3">Option 3</ifx-chip-item>
             </ifx-chip>`,
    });

    const chip = page.rootInstance;

    // Simulate chip item selections
    chip.updateSelectedOptions(
      new CustomEvent("ifxChipItemSelect", {
        detail: {
          value: "option1",
          label: "Option 1",
          selected: true,
          key: 0,
          emitIfxChange: true,
        },
      }),
    );

    chip.updateSelectedOptions(
      new CustomEvent("ifxChipItemSelect", {
        detail: {
          value: "option2",
          label: "Option 2",
          selected: true,
          key: 1,
          emitIfxChange: true,
        },
      }),
    );

    await page.waitForChanges();

    // Check selected options
    expect(chip.selectedOptions.length).toBe(2);
    expect(chip.value).toEqual(["option1", "option2"]);

    // UI should show first two options
    const selectedOptions = page.root.shadowRoot.querySelector(
      ".label__selected-options",
    );
    expect(selectedOptions.textContent.trim()).toBe("Option 1, Option 2");
    // Add a third option
    chip.updateSelectedOptions(
      new CustomEvent("ifxChipItemSelect", {
        detail: {
          value: "option3",
          label: "Option 3",
          selected: true,
          key: 2,
          emitIfxChange: true,
        },
      }),
    );

    await page.waitForChanges();

    // UI should still show just first two options and indicator appears
    expect(chip.selectedOptions.length).toBe(3);
    expect(selectedOptions.textContent.trim()).toBe("Option 1, Option 2");
    const indicator = page.root.shadowRoot.querySelector("ifx-indicator");
    expect(indicator).not.toBeNull();
    expect(indicator.getAttribute("number")).toBe("1"); // Shows 1 more item
  });

  // Event tests
  it("should emit ifxChange event when selection changes", async () => {
    const page = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select an option">
               <ifx-chip-item value="option1">Option 1</ifx-chip-item>
             </ifx-chip>`,
    });

    const chip = page.rootInstance;
    const ifxChangeSpy = jest.fn();
    page.root.addEventListener("ifxChange", ifxChangeSpy);

    // Simulate chip item selection
    chip.updateSelectedOptions(
      new CustomEvent("ifxChipItemSelect", {
        detail: {
          value: "option1",
          label: "Option 1",
          selected: true,
          key: 0,
          emitIfxChange: true,
        },
      }),
    );

    await page.waitForChanges();

    // Check event was emitted
    expect(ifxChangeSpy).toHaveBeenCalled();

    // Event should contain correct data
    const eventData = ifxChangeSpy.mock.calls[0][0].detail;
    expect(eventData.previousSelection).toEqual([]);
    expect(eventData.currentSelection.length).toBe(1);
    expect(eventData.currentSelection[0].value).toBe("option1");
    expect(eventData.name).toBe("Select an option");
  });

  // Unselect button tests
  it("should clear all selections when unselect button is clicked", async () => {
    const page = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select options" variant="multi">
               <ifx-chip-item value="option1">Option 1</ifx-chip-item>
               <ifx-chip-item value="option2">Option 2</ifx-chip-item>
             </ifx-chip>`,
    });

    const chip = page.rootInstance;
    const ifxChangeSpy = jest.fn();
    page.root.addEventListener("ifxChange", ifxChangeSpy);

    // Set up initial selections
    chip.updateSelectedOptions(
      new CustomEvent("ifxChipItemSelect", {
        detail: {
          value: "option1",
          label: "Option 1",
          selected: true,
          key: 0,
          emitIfxChange: true,
        },
      }),
    );

    await page.waitForChanges();
    ifxChangeSpy.mockClear();

    // Mock chip items in DOM
    const chipItems = [
      { selected: true, chipState: {}, setAttribute: jest.fn() },
    ];
    jest.spyOn(chip, "getChipItems").mockImplementation(() => chipItems as any);

    // Click unselect button
    const unselectButton = page.root.shadowRoot.querySelector(
      ".wrapper__unselect-button",
    );
    const clickEvent = new MouseEvent("click", { bubbles: true });
    jest.spyOn(clickEvent, "stopPropagation");
    unselectButton.dispatchEvent(clickEvent);

    await page.waitForChanges();

    // Check event propagation was stopped
    expect(clickEvent.stopPropagation).toHaveBeenCalled();

    // Check selections were cleared
    expect(chip.selectedOptions.length).toBe(0);
    expect(chip.value).toEqual([]);

    // Check ifxChange event was emitted
    expect(ifxChangeSpy).toHaveBeenCalled();
    const eventData = ifxChangeSpy.mock.calls[0][0].detail;
    expect(eventData.currentSelection).toEqual([]);
  });

  // Value synchronization tests
  it("should update selectedOptions when value prop changes", async () => {
    const page = await newSpecPage({
      components: [
        Chip,
        ChipItem,
        MockInfineonIconStencil,
        MockInfineonIndicator,
      ],
      html: `<ifx-chip placeholder="Select options"><ifx-chip-item value="option1">Option 1</ifx-chip-item><ifx-chip-item value="option2">Option 2</ifx-chip-item><ifx-chip-item value="option3">Option 3</ifx-chip-item></ifx-chip>`,
    });

    const chip = page.rootInstance;

    // Set value prop
    page.root.value = "option1";
    await page.waitForChanges();

    // Check selectedOptions was updated
    expect(chip.selectedOptions.length).toBe(1);
    expect(chip.selectedOptions[0].value).toBe("option1");

    // Change to array value
    page.root.value = ["option2", "option3"];
    await page.waitForChanges();

    // Check selectedOptions was updated
    expect(chip.selectedOptions.length).toBe(2);
    expect(chip.selectedOptions[0].value).toBe("option2");
    expect(chip.selectedOptions[1].value).toBe("option3");
  });
});