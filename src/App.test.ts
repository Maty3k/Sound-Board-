import { mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { describe, expect, it } from "vitest";
import App from "./App.vue";

describe("App", () => {
  it("mounts the empty shell", () => {
    const wrapper = mount(App, { global: { plugins: [createPinia()] } });

    expect(wrapper.find("h1").text()).toBe("soundboard");
  });
});
