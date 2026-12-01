# Florida beach warning flags

Source: Florida Statutes §380.276, "Beaches and coastal areas; display of uniform warning and safety flags at public beaches…", https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=0300-0399/0380/Sections/0380.276.html (2026 Florida Statutes)

- "The Department of Environmental Protection, through the Florida Coastal Management Program, shall direct and coordinate the uniform warning and safety flag program."
- The purpose is "to encourage the display of uniform warning and safety flags at public beaches along the coast of the state".
- The statute delegates the flag size, shape, colour and definitions to DEP rule; it does not list the colours itself.

## How Beach Day uses it
- Flags are posted locally by lifeguards and are **not** in any API we use. The app must tell users to check the flags on arrival and never imply it knows today's flag.
- Do not hard-code flag colour meanings in the app unless they are taken from the DEP rule text (needs its own research).
